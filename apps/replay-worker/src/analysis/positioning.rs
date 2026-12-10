use super::geometry::{GOAL_LINE_Y, Vec3, own_y};
use super::heatmap::Heatmap;

pub const SUPERSONIC_SPEED: f32 = 2200.0;
/// Car height above which it is off the ground (in the air or on a wall); it rests near 17.
pub const OFF_GROUND_Z: f32 = 100.0;
const THIRD_Y: f32 = GOAL_LINE_Y / 3.0;

/// One car during one live frame.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CarFrame {
    pub team: u8,
    pub location: Vec3,
    pub velocity: Vec3,
    /// Boost in percent, when the replay replicated it.
    pub boost: Option<f32>,
}

/// Time-weighted totals of one player over live play.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Positioning {
    pub live_seconds: f64,
    pub speed_seconds: f64,
    pub supersonic: f64,
    pub off_ground: f64,
    pub defensive_third: f64,
    pub offensive_third: f64,
    pub behind_ball: f64,
    pub last_defender: f64,
    pub boost_seconds: f64,
    pub boost_area: f64,
    pub zero_boost: f64,
    pub heatmap: Heatmap,
}

impl Positioning {
    /// Adds one live frame of `dt` seconds; `last_defender` tells whether the car is its team's
    /// deepest.
    pub fn add(&mut self, car: &CarFrame, ball: Option<Vec3>, last_defender: bool, dt: f64) {
        self.live_seconds += dt;
        self.heatmap.add(car.team, car.location, dt);
        let y = own_y(car.team, car.location.y);
        let speed = car.velocity.length();
        self.speed_seconds += f64::from(speed) * dt;
        if speed >= SUPERSONIC_SPEED {
            self.supersonic += dt;
        }
        if car.location.z > OFF_GROUND_Z {
            self.off_ground += dt;
        }
        if y < -THIRD_Y {
            self.defensive_third += dt;
        } else if y > THIRD_Y {
            self.offensive_third += dt;
        }
        if ball.is_some_and(|ball| y < own_y(car.team, ball.y)) {
            self.behind_ball += dt;
        }
        if last_defender {
            self.last_defender += dt;
        }
        if let Some(boost) = car.boost {
            self.boost_seconds += dt;
            self.boost_area += f64::from(boost) * dt;
            if boost <= 0.0 {
                self.zero_boost += dt;
            }
        }
    }

    pub fn average_speed(&self) -> f64 {
        ratio(self.speed_seconds, self.live_seconds)
    }

    pub fn average_boost(&self) -> f64 {
        ratio(self.boost_area, self.boost_seconds)
    }
}

fn ratio(total: f64, seconds: f64) -> f64 {
    if seconds > 0.0 { total / seconds } else { 0.0 }
}

/// Index of each team's deepest car, or none when two cars of that team are equally deep.
pub fn last_defenders(cars: &[CarFrame]) -> Vec<bool> {
    let mut flags = vec![false; cars.len()];
    for team in [0, 1] {
        let mut deepest: Option<(usize, f32)> = None;
        let mut tied = false;
        for (index, car) in cars.iter().enumerate().filter(|(_, car)| car.team == team) {
            let y = own_y(team, car.location.y);
            match deepest {
                Some((_, best)) if y > best => {}
                Some((_, best)) if y == best => tied = true,
                _ => {
                    deepest = Some((index, y));
                    tied = false;
                }
            }
        }
        if let (Some((index, _)), false) = (deepest, tied) {
            flags[index] = true;
        }
    }
    flags
}

#[cfg(test)]
mod tests {
    use super::*;

    fn car(team: u8, y: f32, z: f32, speed: f32, boost: Option<f32>) -> CarFrame {
        CarFrame {
            team,
            location: Vec3::new(0.0, y, z),
            velocity: Vec3::new(speed, 0.0, 0.0),
            boost,
        }
    }

    #[test]
    fn sides_are_mirrored_for_orange() {
        let mut blue = Positioning::default();
        let mut orange = Positioning::default();
        let ball = Some(Vec3::new(0.0, 0.0, 93.0));
        blue.add(&car(0, -3000.0, 17.0, 2300.0, Some(0.0)), ball, true, 1.0);
        orange.add(
            &car(1, -3000.0, 400.0, 1000.0, Some(50.0)),
            ball,
            false,
            1.0,
        );
        assert_eq!(blue.defensive_third, 1.0);
        assert_eq!(blue.behind_ball, 1.0);
        assert_eq!(blue.supersonic, 1.0);
        assert_eq!(blue.zero_boost, 1.0);
        assert_eq!(blue.last_defender, 1.0);
        assert_eq!(orange.offensive_third, 1.0);
        assert_eq!(orange.behind_ball, 0.0);
        assert_eq!(orange.off_ground, 1.0);
        assert_eq!(orange.average_boost(), 50.0);
        assert_eq!(orange.average_speed(), 1000.0);
    }

    #[test]
    fn last_defender_is_the_deepest_car_unless_tied() {
        let cars = [
            car(0, -4000.0, 17.0, 0.0, None),
            car(0, -1000.0, 17.0, 0.0, None),
            car(1, 2000.0, 17.0, 0.0, None),
            car(1, 2000.0, 17.0, 0.0, None),
        ];
        assert_eq!(last_defenders(&cars), [true, false, false, false]);
    }
}
