use std::io::BufReader;
use std::net::{Ipv4Addr, TcpStream};
use std::sync::mpsc::Sender;
use std::thread;
use std::time::Duration;

use serde_json::Deserializer;

use super::message::{Envelope, GameEvent, parse};

const RETRY_DELAY: Duration = Duration::from_secs(3);

/// What reaches the recorder: the game's feed, and the player asking to keep what just happened.
pub enum Feed {
    ClipRequested,
    Connected,
    Disconnected,
    Event(GameEvent),
}

/// Reads the game's Stats API socket for as long as the receiver lives, reconnecting whenever the game restarts.
pub fn listen(port: impl Fn() -> Option<u16> + Send + 'static, feed: Sender<Feed>) {
    thread::spawn(move || {
        loop {
            let stream =
                port().and_then(|port| TcpStream::connect((Ipv4Addr::LOCALHOST, port)).ok());

            let Some(stream) = stream else {
                thread::sleep(RETRY_DELAY);
                continue;
            };

            if feed.send(Feed::Connected).is_err() {
                return;
            }

            // WARNING: the game sends its JSON messages back to back with no delimiter, and stalls when nobody reads them.
            let messages =
                Deserializer::from_reader(BufReader::new(stream)).into_iter::<Envelope>();

            for event in messages.map_while(Result::ok).filter_map(parse) {
                if feed.send(Feed::Event(event)).is_err() {
                    return;
                }
            }

            if feed.send(Feed::Disconnected).is_err() {
                return;
            }

            thread::sleep(RETRY_DELAY);
        }
    });
}
