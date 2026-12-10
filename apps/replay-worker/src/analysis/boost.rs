use super::geometry::{BLUE, Vec3};

/// Positions of the six 100-boost pads of a standard soccar field.
pub const BIG_PADS: [Vec3; 6] = [
    Vec3::new(-3072.0, -4096.0, 73.0),
    Vec3::new(3072.0, -4096.0, 73.0),
    Vec3::new(-3584.0, 0.0, 73.0),
    Vec3::new(3584.0, 0.0, 73.0),
    Vec3::new(-3072.0, 4096.0, 73.0),
    Vec3::new(3072.0, 4096.0, 73.0),
];

/// Distance on the ground within which a collecting car took a big pad.
pub const BIG_PAD_RADIUS: f32 = 350.0;

/// The kind of pad a car collected.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Pickup {
    Small,
    Big { stolen: bool },
}

/// Classifies a pickup from the collecting car's position and team.
pub fn classify(car: Vec3, team: u8) -> Pickup {
    BIG_PADS
        .iter()
        .find(|pad| pad.distance_xy(car) <= BIG_PAD_RADIUS)
        .map_or(Pickup::Small, |pad| Pickup::Big {
            stolen: if team == BLUE {
                pad.y > 0.0
            } else {
                pad.y < 0.0
            },
        })
}

/// Converts the replicated boost amount (0 to 255) to percent.
pub fn percent(amount: u8) -> f32 {
    f32::from(amount) * 100.0 / 255.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_pads_by_position_and_side() {
        assert_eq!(
            classify(Vec3::new(3000.0, 4000.0, 17.0), 0),
            Pickup::Big { stolen: true }
        );
        assert_eq!(
            classify(Vec3::new(3000.0, 4000.0, 17.0), 1),
            Pickup::Big { stolen: false }
        );
        assert_eq!(
            classify(Vec3::new(3584.0, 100.0, 17.0), 1),
            Pickup::Big { stolen: false }
        );
        assert_eq!(classify(Vec3::new(0.0, -2816.0, 17.0), 0), Pickup::Small);
        assert_eq!(percent(255), 100.0);
    }
}
