use super::geometry::{BLUE, GOAL_LINE_Y, Vec3};

pub const HEATMAP_COLUMNS: usize = 24;
pub const HEATMAP_ROWS: usize = 30;
const SIDE_WALL_X: f64 = 4096.0;
const COLUMN_WIDTH: f64 = 2.0 * SIDE_WALL_X / HEATMAP_COLUMNS as f64;
const ROW_HEIGHT: f64 = 2.0 * GOAL_LINE_Y as f64 / HEATMAP_ROWS as f64;

/// Live seconds per field cell, seen from the player's own goal: row 0 is the opponent end,
/// column 0 the player's left.
#[derive(Debug, Clone, PartialEq)]
pub struct Heatmap {
    seconds: Vec<f64>,
}

impl Default for Heatmap {
    fn default() -> Self {
        Self {
            seconds: vec![0.0; HEATMAP_COLUMNS * HEATMAP_ROWS],
        }
    }
}

impl Heatmap {
    pub fn add(&mut self, team: u8, location: Vec3, dt: f64) {
        let (x, y) = if team == BLUE {
            (f64::from(location.x), f64::from(location.y))
        } else {
            (-f64::from(location.x), -f64::from(location.y))
        };
        let row = cell(f64::from(GOAL_LINE_Y) - y, ROW_HEIGHT, HEATMAP_ROWS);
        let column = cell(SIDE_WALL_X - x, COLUMN_WIDTH, HEATMAP_COLUMNS);
        self.seconds[row * HEATMAP_COLUMNS + column] += dt;
    }

    pub fn merge(&mut self, other: &Self) {
        for (into, from) in self.seconds.iter_mut().zip(&other.seconds) {
            *into += from;
        }
    }

    /// Tenths of a second per cell, row-major.
    pub fn tenths(&self) -> Vec<u32> {
        self.seconds
            .iter()
            .map(|seconds| (seconds * 10.0).round() as u32)
            .collect()
    }
}

fn cell(offset: f64, size: f64, count: usize) -> usize {
    let index = (offset / size).floor();
    if index <= 0.0 {
        0
    } else {
        (index as usize).min(count - 1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn index(heatmap: &Heatmap) -> Vec<usize> {
        heatmap
            .seconds
            .iter()
            .enumerate()
            .filter(|(_, seconds)| **seconds > 0.0)
            .map(|(index, _)| index)
            .collect()
    }

    #[test]
    fn orange_is_rotated_into_its_own_perspective() {
        let mut blue = Heatmap::default();
        let mut orange = Heatmap::default();
        blue.add(0, Vec3::new(4000.0, -5000.0, 17.0), 1.0);
        orange.add(1, Vec3::new(-4000.0, 5000.0, 17.0), 1.0);
        let last_row_left = (HEATMAP_ROWS - 1) * HEATMAP_COLUMNS;
        assert_eq!(index(&blue), [last_row_left]);
        assert_eq!(index(&orange), [last_row_left]);
    }

    #[test]
    fn positions_outside_the_field_clamp_into_the_edge_cells() {
        let mut heatmap = Heatmap::default();
        heatmap.add(0, Vec3::new(-5000.0, 6000.0, 17.0), 1.0);
        heatmap.add(0, Vec3::new(5000.0, -6000.0, 17.0), 1.0);
        assert_eq!(
            index(&heatmap),
            [HEATMAP_COLUMNS - 1, (HEATMAP_ROWS - 1) * HEATMAP_COLUMNS]
        );
    }

    #[test]
    fn tenths_round_once_after_accumulating() {
        let mut heatmap = Heatmap::default();
        for _ in 0..3 {
            heatmap.add(0, Vec3::new(0.0, 0.0, 17.0), 0.034);
        }
        let tenths = heatmap.tenths();
        assert_eq!(tenths.len(), HEATMAP_COLUMNS * HEATMAP_ROWS);
        assert_eq!(tenths.iter().sum::<u32>(), 1);
        assert_eq!(tenths[15 * HEATMAP_COLUMNS + 12], 1);
    }
}
