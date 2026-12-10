use std::collections::HashMap;

/// Possession time: the last player to touch the ball holds it until another player touches it
/// or play stops.
#[derive(Debug, Default)]
pub struct Possession {
    holder: Option<usize>,
    seconds: HashMap<usize, f64>,
}

impl Possession {
    pub fn touch(&mut self, player: usize) {
        self.holder = Some(player);
    }

    pub fn stop(&mut self) {
        self.holder = None;
    }

    /// Adds live play time to the current holder.
    pub fn tick(&mut self, dt: f64) {
        if let Some(holder) = self.holder {
            *self.seconds.entry(holder).or_default() += dt;
        }
    }

    pub fn seconds(&self, player: usize) -> f64 {
        self.seconds.get(&player).copied().unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn holder_keeps_the_ball_until_another_touch_or_a_stop() {
        let mut possession = Possession::default();
        possession.tick(1.0);
        possession.touch(0);
        possession.tick(2.0);
        possession.touch(0);
        possession.tick(1.0);
        possession.touch(3);
        possession.tick(0.5);
        possession.stop();
        possession.tick(4.0);
        assert_eq!(possession.seconds(0), 3.0);
        assert_eq!(possession.seconds(3), 0.5);
        assert_eq!(possession.seconds(7), 0.0);
    }
}
