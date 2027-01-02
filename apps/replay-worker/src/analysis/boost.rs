use super::geometry::Vec3;

pub const BIG_PADS: [Vec3; 6] = [
    Vec3::new(-3072.0, -4096.0, 73.0),
    Vec3::new(3072.0, -4096.0, 73.0),
    Vec3::new(-3584.0, 0.0, 73.0),
    Vec3::new(3584.0, 0.0, 73.0),
    Vec3::new(-3072.0, 4096.0, 73.0),
    Vec3::new(3072.0, 4096.0, 73.0),
];

pub const BIG_PAD_RADIUS: f32 = 350.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Pickup {
    Small,
    Big,
}

pub fn classify(car: Vec3) -> Pickup {
    if BIG_PADS
        .iter()
        .any(|pad| pad.distance_xy(car) <= BIG_PAD_RADIUS)
    {
        Pickup::Big
    } else {
        Pickup::Small
    }
}

pub fn percent(amount: u8) -> f32 {
    f32::from(amount) * 100.0 / 255.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_pads_by_position() {
        assert_eq!(classify(Vec3::new(3000.0, 4000.0, 17.0)), Pickup::Big);
        assert_eq!(classify(Vec3::new(3584.0, 100.0, 17.0)), Pickup::Big);
        assert_eq!(classify(Vec3::new(0.0, -2816.0, 17.0)), Pickup::Small);
        assert_eq!(percent(255), 100.0);
    }
}
