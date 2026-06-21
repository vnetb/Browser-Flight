/**
 * Browser Flight Game Constants
 */

const CORNER_SPEED = 310;       // Optimal turning speed (knots)
const CRUISE_SPEED = 315;       // Cruise speed (knots)
const MAX_SPEED = 400;          // Afterburner maximum speed (knots)
const MIN_SPEED = 150;          // Stall threshold speed (knots)
const BULLET_SPEED = 900;       // Bullet velocity (m/s equivalent)
const BULLET_LIFETIME = 2.0;    // Bullet lifetime (seconds)

// Altitude settings
const CEILING_ALTITUDE = 10000;          // Absolute flight ceiling (feet)
const CEILING_Y = CEILING_ALTITUDE / 3.28; // Ceiling in Three.js units (~3048.78)
const WARNING_CEILING = 8000;            // Ceiling warning starts (feet)
const WARNING_LOW_ALT = 1500;            // Low altitude warning (feet)

// Sizing & scaling
const MODEL_SCALE = 1.3;        // Plane model visual scaling multiplier
const HITBOX_RADIUS = 26;       // Plane collision detection radius
