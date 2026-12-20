use boxcars::{HeaderProp, RemoteId};
use serde::Serialize;

/// Online platform of a player, as reported to the API.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Default, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Steam,
    Epic,
    Psn,
    Xbox,
    Switch,
    #[default]
    Unknown,
}

pub type Props = [(String, HeaderProp)];

pub fn prop<'a>(props: &'a Props, key: &str) -> Option<&'a HeaderProp> {
    props.iter().find(|(k, _)| k == key).map(|(_, v)| v)
}

pub fn prop_str<'a>(props: &'a Props, key: &str) -> Option<&'a str> {
    prop(props, key).and_then(HeaderProp::as_string)
}

pub fn prop_i32(props: &Props, key: &str) -> Option<i32> {
    prop(props, key).and_then(HeaderProp::as_i32)
}

pub fn prop_f32(props: &Props, key: &str) -> Option<f32> {
    prop(props, key).and_then(HeaderProp::as_float)
}

pub fn header_platform(value: &HeaderProp) -> Option<Platform> {
    let HeaderProp::Byte {
        value: Some(value), ..
    } = value
    else {
        return None;
    };
    Some(match value.as_str() {
        "OnlinePlatform_Steam" => Platform::Steam,
        "OnlinePlatform_Epic" => Platform::Epic,
        "OnlinePlatform_PS4" | "OnlinePlatform_PS3" | "OnlinePlatform_PS5" => Platform::Psn,
        "OnlinePlatform_Dingo" | "OnlinePlatform_Durango" => Platform::Xbox,
        "OnlinePlatform_NNX" | "OnlinePlatform_Switch" => Platform::Switch,
        _ => Platform::Unknown,
    })
}

pub fn header_platform_id(stats: &Props) -> Option<String> {
    let online_id = prop(stats, "OnlineID")
        .and_then(HeaderProp::as_u64)
        .filter(|id| *id != 0)
        .map(|id| id.to_string());
    online_id.or_else(|| {
        let Some(HeaderProp::Struct { fields, .. }) = prop(stats, "PlayerID") else {
            return None;
        };
        prop_str(fields, "EpicAccountId")
            .filter(|id| !id.is_empty())
            .map(str::to_string)
    })
}

pub fn remote_platform(id: &RemoteId) -> (Platform, Option<String>) {
    let (platform, raw) = match id {
        RemoteId::Steam(id) => (Platform::Steam, id.to_string()),
        RemoteId::Epic(id) => (Platform::Epic, id.clone()),
        RemoteId::PlayStation(id) => (Platform::Psn, id.online_id.to_string()),
        RemoteId::PsyNet(id) => (Platform::Psn, id.online_id.to_string()),
        RemoteId::Xbox(id) => (Platform::Xbox, id.to_string()),
        RemoteId::Switch(id) => (Platform::Switch, id.online_id.to_string()),
        _ => (Platform::Unknown, String::new()),
    };
    let id = (!raw.is_empty() && raw != "0").then_some(raw);
    (platform, id)
}
