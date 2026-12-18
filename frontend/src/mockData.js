// Shared data contract between Frontend (teammate) and AWS Backend (you)
export const mockRosterData = {
  roster_date: "2026-12-18",
  cold_wave_simulated: true,

  // 1. Weather for the 4 two-hour night blocks (from Open-Meteo or Cold Wave toggle)
  forecast: [
    { slot: "22:00-00:00", feels_like_c: 10, label: "Cold",   max_outdoor_hours: 2 },
    { slot: "00:00-02:00", feels_like_c: 7,  label: "Cold",   max_outdoor_hours: 2 },
    { slot: "02:00-04:00", feels_like_c: 4,  label: "Severe", max_outdoor_hours: 2 },
    { slot: "04:00-06:00", feels_like_c: 3,  label: "Severe", max_outdoor_hours: 2 },
  ],

  // 2. Security posts (exposed = outdoor cold, sheltered = warm indoor rotation)
  posts: [
    { post_id: "P1", name: "Main Gate",    exposure: "exposed",   priority: 1 },
    { post_id: "P2", name: "Parking Gate", exposure: "exposed",   priority: 2 },
    { post_id: "P3", name: "Lobby Booth",  exposure: "sheltered", priority: 3 },
    { post_id: "P4", name: "CCTV Room",    exposure: "sheltered", priority: 4 },
  ],

  // 3. Guards (used by FairnessPanel & CallInModal)
  guards: [
    { guard_id: "G1", name: "Ravi Kumar",   status: "available", exposed_hours_tonight: 2, severe_slots: 1, total_hours: 4 },
    { guard_id: "G2", name: "Amit Singh",   status: "available", exposed_hours_tonight: 2, severe_slots: 1, total_hours: 4 },
    { guard_id: "G3", name: "Vikram Patel", status: "available", exposed_hours_tonight: 2, severe_slots: 1, total_hours: 4 },
    { guard_id: "G4", name: "Suresh Nair",  status: "available", exposed_hours_tonight: 2, severe_slots: 1, total_hours: 4 },
    { guard_id: "G5", name: "Manoj Verma",  status: "available", exposed_hours_tonight: 2, severe_slots: 0, total_hours: 4 },
    { guard_id: "G6", name: "Deepak Rao",   status: "available", exposed_hours_tonight: 2, severe_slots: 0, total_hours: 4 },
    { guard_id: "G7", name: "Karan Mehta",  status: "available", exposed_hours_tonight: 2, severe_slots: 0, total_hours: 4 },
    { guard_id: "G8", name: "Arjun Das",    status: "available", exposed_hours_tonight: 2, severe_slots: 0, total_hours: 4 },
  ],

  // 4. Tonight's assigned shifts (Posts x Slots grid)
  shifts: [
    { shift_id: "P1#22:00-00:00", post_id: "P1", post_name: "Main Gate",    exposure: "exposed",   slot: "22:00-00:00", weather_label: "Cold",   feels_like_c: 10, guard_id: "G5", guard_name: "Manoj Verma",  status: "assigned" },
    { shift_id: "P1#00:00-02:00", post_id: "P1", post_name: "Main Gate",    exposure: "exposed",   slot: "00:00-02:00", weather_label: "Cold",   feels_like_c: 7,  guard_id: "G6", guard_name: "Deepak Rao",   status: "assigned" },
    { shift_id: "P1#02:00-04:00", post_id: "P1", post_name: "Main Gate",    exposure: "exposed",   slot: "02:00-04:00", weather_label: "Severe", feels_like_c: 4,  guard_id: "G1", guard_name: "Ravi Kumar",   status: "assigned" },
    { shift_id: "P1#04:00-06:00", post_id: "P1", post_name: "Main Gate",    exposure: "exposed",   slot: "04:00-06:00", weather_label: "Severe", feels_like_c: 3,  guard_id: "G2", guard_name: "Amit Singh",   status: "assigned" },

    { shift_id: "P3#02:00-04:00", post_id: "P3", post_name: "Lobby Booth",  exposure: "sheltered", slot: "02:00-04:00", weather_label: "Severe", feels_like_c: 4,  guard_id: "G6", guard_name: "Deepak Rao",   status: "assigned" },
    { shift_id: "P3#04:00-06:00", post_id: "P3", post_name: "Lobby Booth",  exposure: "sheltered", slot: "04:00-06:00", weather_label: "Severe", feels_like_c: 3,  guard_id: "G1", guard_name: "Ravi Kumar",   status: "assigned" },
  ],
};

// Sample response your teammate can use to design ConflictCard.jsx
export const mockConflictResult = {
  slot: "02:00-04:00",
  contested_guard: "Vikram Patel",
  request_a: { post: "Main Gate",    outcome: "SUCCESS", status: "Lock acquired in DynamoDB -> Assigned Vikram Patel" },
  request_b: { post: "Parking Gate", outcome: "BLOCKED_THEN_RETRIED", error: "ConditionalCheckFailedException", fallback_guard: "Suresh Nair", status: "Double-booking prevented -> Safely assigned Suresh Nair" },
};
