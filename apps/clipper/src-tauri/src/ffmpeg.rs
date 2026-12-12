use std::io::{BufRead as _, BufReader};
use std::os::windows::process::CommandExt as _;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::OnceLock;

use anyhow::{Context as _, Result, bail, ensure};
use serde::Deserialize;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const HARDWARE_ENCODERS: [&str; 3] = ["h264_nvenc", "h264_amf", "h264_qsv"];
const SOFTWARE_ENCODER: &str = "h264_mf";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    /// 16:9 for YouTube.
    Landscape,
    /// 9:16 filled by the centre of the picture.
    VerticalCrop,
    /// 9:16 with the whole picture over a blurred copy of itself.
    VerticalFit,
}

impl ExportFormat {
    pub const fn size(self) -> (u32, u32) {
        match self {
            Self::Landscape => (1920, 1080),
            Self::VerticalCrop | Self::VerticalFit => (1080, 1920),
        }
    }

    // WARNING: the bundled ffmpeg is an LGPL build, which has no boxblur or eq filter.
    fn picture(self) -> &'static str {
        match self {
            Self::Landscape => {
                "[0:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1[picture]"
            }
            Self::VerticalCrop => "[0:v]scale=-2:1920,crop=1080:1920,setsar=1[picture]",
            Self::VerticalFit => {
                "[0:v]split[backdrop][whole];\
                 [backdrop]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=10,lutyuv=y=val*0.8,scale=1080:1920[blurred];\
                 [whole]scale=1080:-2[fitted];\
                 [blurred][fitted]overlay=0:(H-h)/2,setsar=1[picture]"
            }
        }
    }
}

/// The filter graph of an export: the picture laid out for its format, under the overlay image when there is one.
pub fn filter_graph(format: ExportFormat, overlay: bool) -> String {
    if overlay {
        format!(
            "{};[picture][1:v]overlay=0:0,format=yuv420p[out]",
            format.picture()
        )
    } else {
        format!("{};[picture]format=yuv420p[out]", format.picture())
    }
}

/// Reads the `Duration: 00:00:15.21` line ffmpeg prints about an input file, in seconds.
fn parse_duration(report: &str) -> Option<f64> {
    let (_, after) = report.split_once("Duration: ")?;
    let mut parts = after.split([':', ',']).map(str::trim);
    let hours: f64 = parts.next()?.parse().ok()?;
    let minutes: f64 = parts.next()?.parse().ok()?;
    let seconds: f64 = parts.next()?.parse().ok()?;

    Some(hours * 3600.0 + minutes * 60.0 + seconds)
}

pub struct ExportJob<'a> {
    pub duration: f64,
    pub format: ExportFormat,
    pub output: &'a Path,
    /// A transparent image of the output size, drawn over the whole export.
    pub overlay: Option<&'a Path>,
    pub source: &'a Path,
    pub start: f64,
}

pub struct MontageJob<'a> {
    /// The length of the clips put together, in seconds.
    pub duration: f64,
    pub output: &'a Path,
    /// A transparent 1920x1080 image drawn over the whole video.
    pub overlay: Option<&'a Path>,
    pub sources: &'a [PathBuf],
}

/// Fits every clip in 1920x1080 and plays them one after the other.
pub fn montage_graph(sources: usize, overlay: bool) -> String {
    let mut graph = String::new();
    let mut joined = String::new();

    for index in 0..sources {
        graph.push_str(&format!(
            "[{index}:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1[v{index}];[{index}:a]aresample=48000[a{index}];"
        ));
        joined.push_str(&format!("[v{index}][a{index}]"));
    }

    let picture = if overlay { "[joined]" } else { "[out]" };

    graph.push_str(&format!(
        "{joined}concat=n={sources}:v=1:a=1{picture}[sound]"
    ));

    if overlay {
        graph.push_str(&format!(";[joined][{sources}:v]overlay[out]"));
    }

    graph
}

pub struct Ffmpeg {
    binary: PathBuf,
    video_encoder: OnceLock<&'static str>,
}

impl Ffmpeg {
    pub fn at(binary: PathBuf) -> Result<Self> {
        ensure!(binary.exists(), "ffmpeg is missing at {}", binary.display());

        Ok(Self {
            binary,
            video_encoder: OnceLock::new(),
        })
    }

    /// The ffmpeg shipped next to the application.
    pub fn beside_executable() -> Result<Self> {
        Self::at(
            std::env::current_exe()
                .context("locating the application")?
                .with_file_name("ffmpeg.exe"),
        )
    }

    fn command(&self) -> Command {
        let mut command = Command::new(&self.binary);

        command
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-hide_banner", "-loglevel", "error", "-y"]);
        command
    }

    fn run(mut command: Command, task: &str) -> Result<()> {
        let output = command
            .stdin(Stdio::null())
            .output()
            .with_context(|| format!("starting ffmpeg for {task}"))?;

        ensure!(
            output.status.success(),
            "{task} failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        );

        Ok(())
    }

    /// Copies a time range out of a recording without re-encoding; it starts on the key frame before `start`.
    pub fn cut(&self, source: &Path, start: f64, duration: f64, output: &Path) -> Result<()> {
        let mut command = self.command();

        command
            .args(["-ss", &format!("{start:.3}"), "-i"])
            .arg(source)
            .args([
                "-t",
                &format!("{duration:.3}"),
                "-c",
                "copy",
                "-avoid_negative_ts",
                "make_zero",
                "-movflags",
                "+faststart",
            ])
            .arg(output);

        Self::run(command, "cutting the clip")
    }

    pub fn duration(&self, source: &Path) -> Result<f64> {
        let output = Command::new(&self.binary)
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-hide_banner", "-i"])
            .arg(source)
            .stdin(Stdio::null())
            .output()
            .context("starting ffmpeg to read the clip")?;

        parse_duration(&String::from_utf8_lossy(&output.stderr))
            .context("reading the duration of the clip")
    }

    pub fn thumbnail(&self, source: &Path, at: f64, output: &Path) -> Result<()> {
        let mut command = self.command();

        command
            .args(["-ss", &format!("{at:.3}"), "-i"])
            .arg(source)
            .args(["-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4"])
            .arg(output);

        Self::run(command, "making the thumbnail")
    }

    fn encodes_with(&self, encoder: &str) -> bool {
        let mut command = self.command();

        command.args([
            "-f",
            "lavfi",
            "-i",
            "color=black:s=640x360:d=0.2",
            "-c:v",
            encoder,
            "-f",
            "null",
            "-",
        ]);

        Self::run(command, "probing the encoder").is_ok()
    }

    fn video_encoder(&self) -> &'static str {
        self.video_encoder.get_or_init(|| {
            HARDWARE_ENCODERS
                .into_iter()
                .find(|encoder| self.encodes_with(encoder))
                .unwrap_or(SOFTWARE_ENCODER)
        })
    }

    /// Renders an export, reporting how much of it is done as a ratio from 0 to 1.
    pub fn export(&self, job: &ExportJob, progress: impl FnMut(f64)) -> Result<()> {
        let mut command = self.command();

        command
            .args([
                "-ss",
                &format!("{:.3}", job.start),
                "-t",
                &format!("{:.3}", job.duration),
                "-i",
            ])
            .arg(job.source);

        if let Some(overlay) = job.overlay {
            command.arg("-i").arg(overlay);
        }

        command.args([
            "-filter_complex",
            &filter_graph(job.format, job.overlay.is_some()),
            "-map",
            "[out]",
            "-map",
            "0:a?",
        ]);

        self.render(command, job.output, job.duration, progress)
    }

    /// Joins clips end to end in one 16:9 video, reporting how much of it is done as a ratio from 0 to 1.
    pub fn montage(&self, job: &MontageJob, progress: impl FnMut(f64)) -> Result<()> {
        let mut command = self.command();

        for source in job.sources {
            command.arg("-i").arg(source);
        }

        if let Some(overlay) = job.overlay {
            command.arg("-i").arg(overlay);
        }

        command.args([
            "-filter_complex",
            &montage_graph(job.sources.len(), job.overlay.is_some()),
            "-map",
            "[out]",
            "-map",
            "[sound]",
        ]);

        self.render(command, job.output, job.duration, progress)
    }

    fn render(
        &self,
        mut command: Command,
        output: &Path,
        duration: f64,
        mut progress: impl FnMut(f64),
    ) -> Result<()> {
        command
            .args([
                "-c:v",
                self.video_encoder(),
                "-b:v",
                "12M",
                "-maxrate",
                "16M",
                "-bufsize",
                "24M",
            ])
            .args([
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-movflags",
                "+faststart",
                "-progress",
                "pipe:1",
                "-nostats",
            ])
            .arg(output);

        let mut child = command
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .context("starting ffmpeg for the export")?;

        if let Some(stdout) = child.stdout.take() {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                let microseconds = line
                    .strip_prefix("out_time_us=")
                    .and_then(|value| value.parse::<f64>().ok());

                if let Some(microseconds) = microseconds {
                    progress((microseconds / 1_000_000.0 / duration).clamp(0.0, 1.0));
                }
            }
        }

        let output = child.wait_with_output().context("waiting for the export")?;

        if !output.status.success() {
            bail!(
                "the export failed: {}",
                String::from_utf8_lossy(&output.stderr).trim()
            );
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The pinned build fetched by `pnpm --filter clipper run fetch:ffmpeg`.
    fn bundled() -> Ffmpeg {
        Ffmpeg::at(
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("binaries")
                .join("ffmpeg-x86_64-pc-windows-msvc.exe"),
        )
        .expect("the bundled ffmpeg; fetch it with: pnpm --filter clipper run fetch:ffmpeg")
    }

    fn generate(ffmpeg: &Ffmpeg, arguments: &[&str], output: &Path) {
        let mut command = ffmpeg.command();

        command.args(arguments).arg(output);
        Ffmpeg::run(command, "generating a test file").expect("a generated test file");
    }

    #[test]
    fn every_format_exports_with_and_without_an_overlay() {
        let ffmpeg = bundled();
        let directory =
            std::env::temp_dir().join(format!("clipper-export-test-{}", std::process::id()));

        std::fs::create_dir_all(&directory).expect("a temporary folder");

        let source = directory.join("source.mp4");
        let recording = [
            "-f",
            "lavfi",
            "-i",
            "testsrc2=s=1280x720:r=60:d=3",
            "-f",
            "lavfi",
            "-i",
            "sine=d=3",
            "-c:v",
            "h264_mf",
            "-c:a",
            "aac",
        ];

        generate(&ffmpeg, &recording, &source);

        for format in [
            ExportFormat::Landscape,
            ExportFormat::VerticalCrop,
            ExportFormat::VerticalFit,
        ] {
            let (width, height) = format.size();
            let overlay = directory.join(format!("overlay-{width}.png"));
            let transparent = format!("color=black@0:s={width}x{height},format=rgba");

            generate(
                &ffmpeg,
                &["-f", "lavfi", "-i", &transparent, "-frames:v", "1"],
                &overlay,
            );

            for overlay in [None, Some(overlay.as_path())] {
                let output = directory.join(format!("export-{width}-{}.mp4", overlay.is_some()));
                let mut reported = 0.0;

                ffmpeg
                    .export(
                        &ExportJob {
                            duration: 2.0,
                            format,
                            output: &output,
                            overlay,
                            source: &source,
                            start: 0.5,
                        },
                        |ratio| reported = ratio,
                    )
                    .expect("the export succeeds");

                let duration = ffmpeg.duration(&output).expect("a readable export");

                assert!(
                    (duration - 2.0).abs() < 0.2,
                    "{format:?} lasts {duration} s"
                );
                assert!(reported > 0.5, "{format:?} reported {reported}");
            }
        }

        let _ = std::fs::remove_dir_all(directory);
    }

    #[test]
    fn the_duration_is_read_from_the_input_report() {
        let report = "Input #0, mov,mp4, from 'clip.mp4':
  Duration: 00:01:15.50, start: 0.000000, bitrate: 1083 kb/s";

        assert_eq!(parse_duration(report), Some(75.5));
        assert_eq!(parse_duration("clip.mp4: No such file or directory"), None);
    }

    #[test]
    fn a_montage_plays_its_clips_one_after_the_other() {
        let ffmpeg = bundled();
        let directory =
            std::env::temp_dir().join(format!("clipper-montage-test-{}", std::process::id()));

        std::fs::create_dir_all(&directory).expect("a temporary folder");

        let sources: Vec<PathBuf> = [("1280x720", 60), ("1920x1080", 50)]
            .iter()
            .map(|(size, rate)| {
                let source = directory.join(format!("source-{rate}.mp4"));
                let picture = format!("testsrc2=s={size}:r={rate}:d=2");

                generate(
                    &ffmpeg,
                    &[
                        "-f", "lavfi", "-i", &picture, "-f", "lavfi", "-i", "sine=d=2", "-c:v",
                        "h264_mf", "-c:a", "aac",
                    ],
                    &source,
                );
                source
            })
            .collect();
        let output = directory.join("montage.mp4");

        ffmpeg
            .montage(
                &MontageJob {
                    duration: 4.0,
                    output: &output,
                    overlay: None,
                    sources: &sources,
                },
                |_| {},
            )
            .expect("a montage");

        let duration = ffmpeg.duration(&output).expect("the montage duration");

        assert!(
            (duration - 4.0).abs() < 0.3,
            "the montage lasts {duration} s"
        );

        let _ = std::fs::remove_dir_all(&directory);
    }
}
