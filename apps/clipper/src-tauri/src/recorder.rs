use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use anyhow::{Context as _, Result, anyhow};
use serde::{Deserialize, Serialize};
use wasapi::{AudioClient, Direction, SampleType, StreamMode, WaveFormat, initialize_mta};
use windows_capture::capture::{CaptureControl, Context, GraphicsCaptureApiHandler};
use windows_capture::encoder::{
    AudioSettingsBuilder, ContainerSettingsBuilder, VideoEncoder, VideoSettingsBuilder,
    VideoSettingsSubType,
};
use windows_capture::frame::Frame;
use windows_capture::graphics_capture_api::InternalCaptureControl;
use windows_capture::settings::{
    ColorFormat, CursorCaptureSettings, DirtyRegionSettings, DrawBorderSettings,
    MinimumUpdateIntervalSettings, SecondaryWindowSettings, Settings,
};
use windows_capture::window::Window;

const GAME_WINDOW_TITLE: &str = "Rocket League (";
const DEFAULT_REFRESH_RATE: u32 = 60;
const SMALLEST_RECORDED_HEIGHT: u32 = 360;
const AUDIO_SAMPLE_RATE: u32 = 48_000;
const AUDIO_BLOCK_ALIGN: usize = 4;
const AUDIO_MAX_LAG_FRAMES: u64 = 4_800;
const AUDIO_LAG_AFTER_PADDING_FRAMES: u64 = 960;

type HandlerError = Box<dyn std::error::Error + Send + Sync>;

/// How much the encoder may spend on the picture.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Quality {
    High,
    Highest,
    Standard,
}

impl Quality {
    const fn bits_per_pixel_per_frame(self) -> f64 {
        match self {
            Self::Standard => 0.08,
            Self::High => 0.16,
            Self::Highest => 0.3,
        }
    }
}

/// The recording rate for a screen: the highest one up to `highest` that keeps every recorded frame the same number of screen refreshes apart, since any other rate judders.
fn frame_rate_for(refresh_rate: u32, highest: u32) -> u32 {
    (1..=refresh_rate)
        .filter(|divisor| refresh_rate.is_multiple_of(*divisor))
        .map(|divisor| refresh_rate / divisor)
        .find(|rate| *rate <= highest)
        .filter(|rate| *rate * 5 >= highest * 4)
        .unwrap_or(highest)
}

struct Shared {
    encoder: Mutex<Option<VideoEncoder>>,
    first_frame: OnceLock<Instant>,
    stop_audio: AtomicBool,
}

struct Flags {
    audio: bool,
    frame_rate: u32,
    height: u32,
    path: PathBuf,
    quality: Quality,
    shared: Arc<Shared>,
    width: u32,
}

struct Handler {
    frame_interval: i64,
    next_frame_due: i64,
    shared: Arc<Shared>,
}

impl GraphicsCaptureApiHandler for Handler {
    type Flags = Flags;
    type Error = HandlerError;

    fn new(ctx: Context<Self::Flags>) -> Result<Self, Self::Error> {
        let Flags {
            audio,
            frame_rate,
            height,
            path,
            quality,
            shared,
            width,
        } = ctx.flags;
        let bitrate = f64::from(width)
            * f64::from(height)
            * f64::from(frame_rate)
            * quality.bits_per_pixel_per_frame();

        let encoder = VideoEncoder::new(
            VideoSettingsBuilder::new(width, height)
                .sub_type(VideoSettingsSubType::H264)
                .frame_rate(frame_rate)
                .bitrate(bitrate as u32),
            AudioSettingsBuilder::new()
                .sample_rate(AUDIO_SAMPLE_RATE)
                .disabled(!audio),
            ContainerSettingsBuilder::new(),
            &path,
        )?;

        *shared.encoder.lock().expect("encoder lock") = Some(encoder);

        Ok(Self {
            frame_interval: 10_000_000 / i64::from(frame_rate),
            next_frame_due: 0,
            shared,
        })
    }

    fn on_frame_arrived(
        &mut self,
        frame: &mut Frame,
        _capture_control: InternalCaptureControl,
    ) -> Result<(), Self::Error> {
        let interval = self.frame_interval;
        let timestamp = frame.timestamp()?.Duration;

        if timestamp < self.next_frame_due {
            return Ok(());
        }

        self.next_frame_due = (self.next_frame_due + interval).max(timestamp - interval);

        if let Some(encoder) = self.shared.encoder.lock().expect("encoder lock").as_mut() {
            encoder.send_frame(frame)?;
            self.shared.first_frame.get_or_init(Instant::now);
        }

        Ok(())
    }

    fn on_closed(&mut self) -> Result<(), Self::Error> {
        finish(&self.shared)?;

        Ok(())
    }
}

fn finish(shared: &Shared) -> Result<()> {
    shared.stop_audio.store(true, Ordering::Relaxed);

    let encoder = shared.encoder.lock().expect("encoder lock").take();

    if let Some(encoder) = encoder {
        encoder.finish().context("finalizing the recording")?;
    }

    Ok(())
}

fn open_game_audio(process_id: u32) -> Result<AudioClient> {
    let format = WaveFormat::new(16, 16, SampleType::Int, AUDIO_SAMPLE_RATE as usize, 2, None);
    let mut client = AudioClient::new_application_loopback_client(process_id, true)
        .map_err(|error| anyhow!("opening the game audio: {error}"))?;

    client
        .initialize_client(
            &format,
            Direction::Capture,
            StreamMode::EventsShared {
                autoconvert: true,
                buffer_duration_hns: 0,
            },
            None,
        )
        .map_err(|error| anyhow!("initializing the game audio: {error}"))?;

    Ok(client)
}

fn pump_audio(client: &AudioClient, shared: &Shared) -> Result<()> {
    let event = client
        .set_get_eventhandle()
        .map_err(|error| anyhow!("{error}"))?;
    let capture = client
        .get_audiocaptureclient()
        .map_err(|error| anyhow!("{error}"))?;
    let mut queue: VecDeque<u8> = VecDeque::new();
    let mut frames_sent: u64 = 0;

    client.start_stream().map_err(|error| anyhow!("{error}"))?;

    while !shared.stop_audio.load(Ordering::Relaxed) {
        let _ = event.wait_for_event(20);

        while capture
            .get_next_packet_size()
            .map_err(|error| anyhow!("{error}"))?
            .unwrap_or(0)
            > 0
        {
            capture
                .read_from_device_to_deque(&mut queue)
                .map_err(|error| anyhow!("{error}"))?;
        }

        let Some(first_frame) = shared.first_frame.get() else {
            queue.clear();
            continue;
        };

        let expected = (first_frame.elapsed().as_secs_f64() * f64::from(AUDIO_SAMPLE_RATE)) as u64;
        let queued = (queue.len() / AUDIO_BLOCK_ALIGN) as u64;
        let mut buffer: Vec<u8> = Vec::new();

        if frames_sent + queued + AUDIO_MAX_LAG_FRAMES < expected {
            let silence = expected - frames_sent - queued - AUDIO_LAG_AFTER_PADDING_FRAMES;

            buffer.resize(silence as usize * AUDIO_BLOCK_ALIGN, 0);
        }

        buffer.extend(queue.drain(..queued as usize * AUDIO_BLOCK_ALIGN));

        if buffer.is_empty() {
            continue;
        }

        frames_sent += (buffer.len() / AUDIO_BLOCK_ALIGN) as u64;

        match shared.encoder.lock().expect("encoder lock").as_mut() {
            Some(encoder) => encoder.send_audio_buffer(&buffer, 0)?,
            None => break,
        }
    }

    let _ = client.stop_stream();

    Ok(())
}

/// Whether the window shows the game: minimized, it reports a few pixels, which the H.264 encoder refuses.
pub fn is_on_screen(window: &Window) -> bool {
    window
        .height()
        .is_ok_and(|height| height as u32 >= SMALLEST_RECORDED_HEIGHT)
}

/// The Rocket League window, when the game is running and has one.
pub fn find_game_window() -> Option<Window> {
    // WARNING: the game's anti-cheat denies access to its process, so its name cannot be read; only the window title can.
    Window::enumerate().ok()?.into_iter().find(|window| {
        window
            .title()
            .is_ok_and(|title| title.starts_with(GAME_WINDOW_TITLE))
    })
}

/// A window recording to an MP4 file: H.264 video with the window's own audio.
pub struct Recording {
    audio: Option<JoinHandle<()>>,
    control: CaptureControl<Handler, HandlerError>,
    shared: Arc<Shared>,
}

impl Recording {
    pub fn start(
        window: Window,
        path: &Path,
        highest_frame_rate: u32,
        quality: Quality,
    ) -> Result<Self> {
        let process_id = window.process_id().map_err(|error| anyhow!("{error}"))?;
        let width = (window.width().map_err(|error| anyhow!("{error}"))? as u32) & !1;
        let height = (window.height().map_err(|error| anyhow!("{error}"))? as u32) & !1;

        let refresh_rate = window
            .monitor()
            .and_then(|monitor| monitor.refresh_rate().ok())
            .filter(|rate| *rate > 0)
            .unwrap_or(DEFAULT_REFRESH_RATE);
        let frame_rate = frame_rate_for(refresh_rate, highest_frame_rate);

        // WARNING: Windows hands frames over on screen refreshes, so the wait between two of them ends half a refresh early to land on the intended one.
        let frame_wait = Duration::from_micros(
            1_000_000 / u64::from(frame_rate) - 500_000 / u64::from(refresh_rate),
        );

        let shared = Arc::new(Shared {
            encoder: Mutex::new(None),
            first_frame: OnceLock::new(),
            stop_audio: AtomicBool::new(false),
        });

        let (audio_ready, audio_opened) = std::sync::mpsc::channel::<bool>();
        let audio_shared = Arc::clone(&shared);

        let audio = thread::spawn(move || {
            let _ = initialize_mta();

            match open_game_audio(process_id) {
                Ok(client) => {
                    let _ = audio_ready.send(true);

                    if let Err(error) = pump_audio(&client, &audio_shared) {
                        eprintln!("game audio stopped: {error:#}");
                    }
                }
                Err(error) => {
                    eprintln!("recording without audio: {error:#}");
                    let _ = audio_ready.send(false);
                }
            }
        });

        let has_audio = audio_opened
            .recv_timeout(Duration::from_secs(5))
            .unwrap_or(false);

        let settings = Settings::new(
            window,
            CursorCaptureSettings::WithoutCursor,
            DrawBorderSettings::WithoutBorder,
            SecondaryWindowSettings::Default,
            MinimumUpdateIntervalSettings::Custom(frame_wait),
            DirtyRegionSettings::Default,
            ColorFormat::Bgra8,
            Flags {
                audio: has_audio,
                frame_rate,
                height,
                path: path.to_path_buf(),
                quality,
                shared: Arc::clone(&shared),
                width,
            },
        );

        let control = Handler::start_free_threaded(settings)
            .map_err(|error| anyhow!("starting the capture: {error}"))?;

        Ok(Self {
            audio: has_audio.then_some(audio),
            control,
            shared,
        })
    }

    /// Seconds since the first recorded frame, which is the timeline of the file.
    pub fn position(&self) -> Option<f64> {
        self.shared
            .first_frame
            .get()
            .map(|first_frame| first_frame.elapsed().as_secs_f64())
    }

    pub fn is_finished(&self) -> bool {
        self.control.is_finished()
    }

    pub fn stop(self) -> Result<()> {
        self.shared.stop_audio.store(true, Ordering::Relaxed);

        if let Some(audio) = self.audio {
            let _ = audio.join();
        }

        let stopped = self
            .control
            .stop()
            .map_err(|error| anyhow!("stopping the capture: {error}"));

        finish(&self.shared)?;
        stopped
    }
}

#[cfg(test)]
mod tests {
    use super::frame_rate_for;

    #[test]
    fn the_recording_rate_divides_the_screen_refresh_rate() {
        assert_eq!(frame_rate_for(60, 60), 60);
        assert_eq!(frame_rate_for(120, 60), 60);
        assert_eq!(frame_rate_for(144, 60), 48);
        assert_eq!(frame_rate_for(165, 60), 55);
        assert_eq!(frame_rate_for(200, 60), 50);
        assert_eq!(frame_rate_for(240, 60), 60);
    }

    #[test]
    fn a_lower_highest_rate_is_divided_the_same_way() {
        assert_eq!(frame_rate_for(60, 30), 30);
        assert_eq!(frame_rate_for(144, 30), 24);
        assert_eq!(frame_rate_for(240, 30), 30);
    }

    #[test]
    fn a_screen_with_no_smooth_divisor_records_at_the_highest_rate() {
        assert_eq!(frame_rate_for(75, 60), 60);
        assert_eq!(frame_rate_for(170, 60), 60);
    }
}
