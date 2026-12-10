use boxcars::Vector3f;

/// A point or velocity in Unreal units.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Vec3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

impl Vec3 {
    pub const fn new(x: f32, y: f32, z: f32) -> Self {
        Self { x, y, z }
    }

    pub fn length(self) -> f32 {
        (self.x * self.x + self.y * self.y + self.z * self.z).sqrt()
    }

    pub fn distance(self, other: Self) -> f32 {
        Self::new(self.x - other.x, self.y - other.y, self.z - other.z).length()
    }

    pub fn distance_xy(self, other: Self) -> f32 {
        ((self.x - other.x).powi(2) + (self.y - other.y).powi(2)).sqrt()
    }
}

impl From<Vector3f> for Vec3 {
    fn from(v: Vector3f) -> Self {
        Self::new(v.x, v.y, v.z)
    }
}

pub const BLUE: u8 = 0;

/// Distance from the centre to each goal line.
pub const GOAL_LINE_Y: f32 = 5120.0;

/// The y coordinate seen from the team's side, so that its own goal is always at `-GOAL_LINE_Y`.
pub fn own_y(team: u8, y: f32) -> f32 {
    if team == BLUE { y } else { -y }
}
