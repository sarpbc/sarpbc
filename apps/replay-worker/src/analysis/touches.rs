use std::collections::HashMap;

use super::geometry::Vec3;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BallSample {
    pub time: f32,
    pub location: Vec3,
    pub velocity: Vec3,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CarSample {
    pub player: usize,
    pub team: u8,
    pub location: Vec3,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Touch {
    pub time: f32,
    pub player: usize,
    pub ball_z: f32,
    pub car_z: f32,
}

const GRAVITY_Z: f32 = -650.0;
pub const IMPULSE_THRESHOLD: f32 = 150.0;
pub const CONTACT_RADIUS: f32 = 300.0;
pub const CONFIRMED_RADIUS: f32 = 500.0;
pub const DEBOUNCE_SECONDS: f32 = 0.15;
const MAX_GAP_SECONDS: f32 = 0.5;

#[derive(Debug, Default)]
pub struct TouchDetector {
    previous: Option<BallSample>,
    last_touch: HashMap<usize, f32>,
    last_any: Option<f32>,
}

impl TouchDetector {
    pub fn reset_ball(&mut self) {
        self.previous = None;
    }

    pub fn on_ball(&mut self, sample: BallSample, cars: &[CarSample]) -> Option<Touch> {
        let previous = self.previous.replace(sample)?;
        let dt = sample.time - previous.time;
        if dt <= 0.0 || dt > MAX_GAP_SECONDS {
            return None;
        }
        let expected = Vec3::new(
            previous.velocity.x,
            previous.velocity.y,
            previous.velocity.z + GRAVITY_Z * dt,
        );
        if sample.velocity.distance(expected) < IMPULSE_THRESHOLD {
            return None;
        }
        let car = nearest(cars, sample.location, None)?;
        if car.location.distance(sample.location) > CONTACT_RADIUS {
            return None;
        }
        self.credit(sample.time, car, sample.location)
    }

    pub fn on_confirmed(
        &mut self,
        time: f32,
        ball: Vec3,
        team: Option<u8>,
        cars: &[CarSample],
    ) -> Option<Touch> {
        if self
            .last_any
            .is_some_and(|last| time - last <= DEBOUNCE_SECONDS)
        {
            return None;
        }
        let car = nearest(cars, ball, team)?;
        if car.location.distance(ball) > CONFIRMED_RADIUS {
            return None;
        }
        self.credit(time, car, ball)
    }

    fn credit(&mut self, time: f32, car: CarSample, ball: Vec3) -> Option<Touch> {
        if self
            .last_touch
            .get(&car.player)
            .is_some_and(|last| time - last <= DEBOUNCE_SECONDS)
        {
            return None;
        }
        self.last_touch.insert(car.player, time);
        self.last_any = Some(time);
        Some(Touch {
            time,
            player: car.player,
            ball_z: ball.z,
            car_z: car.location.z,
        })
    }
}

fn nearest(cars: &[CarSample], point: Vec3, team: Option<u8>) -> Option<CarSample> {
    cars.iter()
        .filter(|car| team.is_none_or(|team| car.team == team))
        .min_by(|a, b| {
            a.location
                .distance(point)
                .total_cmp(&b.location.distance(point))
        })
        .copied()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ball(time: f32, location: Vec3, velocity: Vec3) -> BallSample {
        BallSample {
            time,
            location,
            velocity,
        }
    }

    fn car(player: usize, team: u8, location: Vec3) -> CarSample {
        CarSample {
            player,
            team,
            location,
        }
    }

    #[test]
    fn credits_a_velocity_change_to_the_nearby_car() {
        let mut detector = TouchDetector::default();
        let cars = [
            car(0, 0, Vec3::new(0.0, -150.0, 17.0)),
            car(1, 1, Vec3::new(0.0, 2000.0, 17.0)),
        ];
        let at = Vec3::new(0.0, 0.0, 93.0);
        assert_eq!(
            detector.on_ball(ball(1.0, at, Vec3::default()), &cars),
            None
        );
        let touch = detector
            .on_ball(ball(1.033, at, Vec3::new(0.0, 1500.0, 0.0)), &cars)
            .unwrap();
        assert_eq!(touch.player, 0);
    }

    #[test]
    fn ignores_free_flight_and_bounces_without_a_car() {
        let mut detector = TouchDetector::default();
        let cars = [car(0, 0, Vec3::new(0.0, -3000.0, 17.0))];
        let at = Vec3::new(0.0, 0.0, 500.0);
        detector.on_ball(ball(1.0, at, Vec3::new(0.0, 800.0, 0.0)), &cars);
        let falling = Vec3::new(0.0, 800.0, GRAVITY_Z * 0.033);
        assert_eq!(detector.on_ball(ball(1.033, at, falling), &cars), None);
        let bounced = Vec3::new(0.0, -800.0, 0.0);
        assert_eq!(detector.on_ball(ball(1.066, at, bounced), &cars), None);
    }

    #[test]
    fn debounces_one_contact_over_several_updates() {
        let mut detector = TouchDetector::default();
        let cars = [car(0, 0, Vec3::new(0.0, -150.0, 17.0))];
        let at = Vec3::new(0.0, 0.0, 93.0);
        detector.on_ball(ball(1.0, at, Vec3::default()), &cars);
        assert!(
            detector
                .on_ball(ball(1.033, at, Vec3::new(0.0, 700.0, 0.0)), &cars)
                .is_some()
        );
        assert!(
            detector
                .on_ball(ball(1.066, at, Vec3::new(0.0, 1500.0, 0.0)), &cars)
                .is_none()
        );
        assert!(detector.on_confirmed(1.07, at, Some(0), &cars).is_none());
    }

    #[test]
    fn confirmed_touch_goes_to_the_nearest_car_of_the_team() {
        let mut detector = TouchDetector::default();
        let cars = [
            car(0, 0, Vec3::new(0.0, -100.0, 17.0)),
            car(1, 1, Vec3::new(0.0, 250.0, 17.0)),
        ];
        let touch = detector
            .on_confirmed(2.0, Vec3::new(0.0, 0.0, 93.0), Some(1), &cars)
            .unwrap();
        assert_eq!(touch.player, 1);
    }
}
