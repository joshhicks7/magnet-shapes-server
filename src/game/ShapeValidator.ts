/**
 * ==========================================
 * SHAPE VALIDATOR & PHYSICS
 * ==========================================
 * Validates if positions are within shape boundaries
 * Simulates magnetic attraction physics
 */

import { Position, ShapeType, Magnet, MagnetMovement, GAME_CONFIG } from '../types';

/**
 * Shape boundary definitions
 * These define the clickable/valid areas for each shape type
 */

// ==========================================
// CIRCLE SHAPE
// ==========================================
const CIRCLE_SHAPE = {
  centerX: GAME_CONFIG.CANVAS_WIDTH / 2,
  centerY: GAME_CONFIG.CANVAS_HEIGHT / 2,
  radius: 200,
};

// ==========================================
// CAT SHAPE (simplified polygon approximation)
// ==========================================
const CAT_SHAPE = {
  bodyCenter: { x: 400, y: 380 },
  bodyRadiusX: 120,
  bodyRadiusY: 80,
  headCenter: { x: 400, y: 220 },
  headRadius: 70,
  leftEar: [
    { x: 340, y: 160 },
    { x: 320, y: 100 },
    { x: 360, y: 130 },
  ],
  rightEar: [
    { x: 460, y: 160 },
    { x: 480, y: 100 },
    { x: 440, y: 130 },
  ],
  tailPoints: [
    { x: 520, y: 350 },
    { x: 580, y: 320 },
    { x: 600, y: 280 },
    { x: 580, y: 260 },
    { x: 560, y: 300 },
    { x: 520, y: 330 },
  ],
};

// ==========================================
// SHARK SHAPE (polygon approximation)
// ==========================================
const SHARK_SHAPE = {
  bodyPoints: [
    { x: 150, y: 300 },
    { x: 250, y: 250 },
    { x: 400, y: 220 },
    { x: 420, y: 150 },
    { x: 440, y: 220 },
    { x: 550, y: 240 },
    { x: 650, y: 200 },
    { x: 600, y: 300 },
    { x: 650, y: 400 },
    { x: 550, y: 360 },
    { x: 400, y: 380 },
    { x: 300, y: 400 },
    { x: 320, y: 450 },
    { x: 280, y: 380 },
    { x: 200, y: 350 },
  ],
};

// ==========================================
// TREE SHAPE (polygon approximation)
// ==========================================
const TREE_SHAPE = {
  trunkLeft: 370,
  trunkRight: 430,
  trunkTop: 400,
  trunkBottom: 550,
  foliage: [
    [
      { x: 400, y: 120 },
      { x: 250, y: 300 },
      { x: 550, y: 300 },
    ],
    [
      { x: 400, y: 80 },
      { x: 280, y: 220 },
      { x: 520, y: 220 },
    ],
    [
      { x: 400, y: 50 },
      { x: 320, y: 150 },
      { x: 480, y: 150 },
    ],
  ],
};

// ==========================================
// SQUARE SHAPE
// ==========================================
const SQUARE_SHAPE = {
  centerX: GAME_CONFIG.CANVAS_WIDTH / 2,
  centerY: GAME_CONFIG.CANVAS_HEIGHT / 2,
  size: 350, // width and height
};

// ==========================================
// RECTANGLE SHAPE
// ==========================================
const RECTANGLE_SHAPE = {
  centerX: GAME_CONFIG.CANVAS_WIDTH / 2,
  centerY: GAME_CONFIG.CANVAS_HEIGHT / 2,
  width: 500,
  height: 300,
};

// ==========================================
// TRIANGLE SHAPE (equilateral)
// ==========================================
const TRIANGLE_SHAPE = {
  points: [
    { x: 400, y: 80 },   // top
    { x: 180, y: 480 },  // bottom left
    { x: 620, y: 480 },  // bottom right
  ],
};

// ==========================================
// DIAMOND SHAPE (rhombus)
// ==========================================
const DIAMOND_SHAPE = {
  points: [
    { x: 400, y: 60 },   // top
    { x: 600, y: 300 },  // right
    { x: 400, y: 540 },  // bottom
    { x: 200, y: 300 },  // left
  ],
};

// ==========================================
// STAR SHAPE (5-pointed)
// ==========================================
const STAR_SHAPE = (() => {
  const cx = GAME_CONFIG.CANVAS_WIDTH / 2;
  const cy = GAME_CONFIG.CANVAS_HEIGHT / 2;
  const outerRadius = 220;
  const innerRadius = 90;
  const points: Position[] = [];
  
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI / 5) - Math.PI / 2; // Start from top
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    points.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    });
  }
  
  return { points };
})();

// ==========================================
// HEART SHAPE (approximated with bezier-like polygon)
// ==========================================
const HEART_SHAPE = (() => {
  const cx = GAME_CONFIG.CANVAS_WIDTH / 2;
  const points: Position[] = [];
  const scale = 12;
  
  // Heart parametric equation points
  for (let t = 0; t <= Math.PI * 2; t += 0.1) {
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    points.push({
      x: cx + x * scale,
      y: 300 + y * scale,
    });
  }
  
  return { points };
})();

// ==========================================
// GEOMETRY HELPERS
// ==========================================

function isPointInCircle(point: Position, centerX: number, centerY: number, radius: number): boolean {
  const dx = point.x - centerX;
  const dy = point.y - centerY;
  return dx * dx + dy * dy <= radius * radius;
}

function isPointInEllipse(point: Position, centerX: number, centerY: number, radiusX: number, radiusY: number): boolean {
  const dx = point.x - centerX;
  const dy = point.y - centerY;
  return (dx * dx) / (radiusX * radiusX) + (dy * dy) / (radiusY * radiusY) <= 1;
}

function isPointInPolygon(point: Position, polygon: Position[]): boolean {
  let inside = false;
  const n = polygon.length;
  
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    
    const intersect = ((yi > point.y) !== (yj > point.y)) &&
      (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
    
    if (intersect) inside = !inside;
  }
  
  return inside;
}

function isPointInRect(point: Position, left: number, right: number, top: number, bottom: number): boolean {
  return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
}

// ==========================================
// SHAPE VALIDATION
// ==========================================

function isInsideCircleShape(position: Position): boolean {
  return isPointInCircle(position, CIRCLE_SHAPE.centerX, CIRCLE_SHAPE.centerY, CIRCLE_SHAPE.radius);
}

function isInsideCatShape(position: Position): boolean {
  if (isPointInEllipse(position, CAT_SHAPE.bodyCenter.x, CAT_SHAPE.bodyCenter.y, CAT_SHAPE.bodyRadiusX, CAT_SHAPE.bodyRadiusY)) return true;
  if (isPointInCircle(position, CAT_SHAPE.headCenter.x, CAT_SHAPE.headCenter.y, CAT_SHAPE.headRadius)) return true;
  if (isPointInPolygon(position, CAT_SHAPE.leftEar)) return true;
  if (isPointInPolygon(position, CAT_SHAPE.rightEar)) return true;
  if (isPointInPolygon(position, CAT_SHAPE.tailPoints)) return true;
  return false;
}

function isInsideSharkShape(position: Position): boolean {
  return isPointInPolygon(position, SHARK_SHAPE.bodyPoints);
}

function isInsideTreeShape(position: Position): boolean {
  if (isPointInRect(position, TREE_SHAPE.trunkLeft, TREE_SHAPE.trunkRight, TREE_SHAPE.trunkTop, TREE_SHAPE.trunkBottom)) return true;
  for (const layer of TREE_SHAPE.foliage) {
    if (isPointInPolygon(position, layer)) return true;
  }
  return false;
}

function isInsideSquareShape(position: Position): boolean {
  const halfSize = SQUARE_SHAPE.size / 2;
  return isPointInRect(
    position,
    SQUARE_SHAPE.centerX - halfSize,
    SQUARE_SHAPE.centerX + halfSize,
    SQUARE_SHAPE.centerY - halfSize,
    SQUARE_SHAPE.centerY + halfSize
  );
}

function isInsideRectangleShape(position: Position): boolean {
  const halfWidth = RECTANGLE_SHAPE.width / 2;
  const halfHeight = RECTANGLE_SHAPE.height / 2;
  return isPointInRect(
    position,
    RECTANGLE_SHAPE.centerX - halfWidth,
    RECTANGLE_SHAPE.centerX + halfWidth,
    RECTANGLE_SHAPE.centerY - halfHeight,
    RECTANGLE_SHAPE.centerY + halfHeight
  );
}

function isInsideTriangleShape(position: Position): boolean {
  return isPointInPolygon(position, TRIANGLE_SHAPE.points);
}

function isInsideDiamondShape(position: Position): boolean {
  return isPointInPolygon(position, DIAMOND_SHAPE.points);
}

function isInsideStarShape(position: Position): boolean {
  return isPointInPolygon(position, STAR_SHAPE.points);
}

function isInsideHeartShape(position: Position): boolean {
  return isPointInPolygon(position, HEART_SHAPE.points);
}

export function isPositionInsideShape(position: Position, shapeType: ShapeType): boolean {
  switch (shapeType) {
    case 'circle': return isInsideCircleShape(position);
    case 'square': return isInsideSquareShape(position);
    case 'rectangle': return isInsideRectangleShape(position);
    case 'triangle': return isInsideTriangleShape(position);
    case 'diamond': return isInsideDiamondShape(position);
    case 'star': return isInsideStarShape(position);
    case 'heart': return isInsideHeartShape(position);
    case 'cat': return isInsideCatShape(position);
    case 'shark': return isInsideSharkShape(position);
    case 'tree': return isInsideTreeShape(position);
    default: return false;
  }
}

// ==========================================
// DISTANCE & PHYSICS HELPERS
// ==========================================

export function getDistance(pos1: Position, pos2: Position): number {
  const dx = pos1.x - pos2.x;
  const dy = pos1.y - pos2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Constrain a position to stay within the shape boundary
 */
function constrainToShape(position: Position, shapeType: ShapeType): Position {
  if (isPositionInsideShape(position, shapeType)) {
    return position;
  }
  
  // For circle shape, constrain to radius
  if (shapeType === 'circle') {
    const dx = position.x - CIRCLE_SHAPE.centerX;
    const dy = position.y - CIRCLE_SHAPE.centerY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > CIRCLE_SHAPE.radius) {
      const scale = (CIRCLE_SHAPE.radius - GAME_CONFIG.MAGNET_RADIUS) / dist;
      return {
        x: CIRCLE_SHAPE.centerX + dx * scale,
        y: CIRCLE_SHAPE.centerY + dy * scale,
      };
    }
  }
  
  // For other shapes, try to find nearest valid position
  // Simple approach: move towards center of canvas
  const centerX = GAME_CONFIG.CANVAS_WIDTH / 2;
  const centerY = GAME_CONFIG.CANVAS_HEIGHT / 2;
  
  let testPos = { ...position };
  const dx = centerX - position.x;
  const dy = centerY - position.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  
  // Move incrementally toward center until inside shape
  for (let t = 0.1; t <= 1; t += 0.1) {
    testPos = {
      x: position.x + dx * t,
      y: position.y + dy * t,
    };
    if (isPositionInsideShape(testPos, shapeType)) {
      return testPos;
    }
  }
  
  return position; // Fallback
}

// ==========================================
// MAGNETIC ATTRACTION PHYSICS
// ==========================================

/**
 * Simulate magnetic attraction ONLY for the newly placed magnet
 * Only the new magnet and magnets within its attraction range will move
 * Existing magnets don't attract to each other on subsequent turns
 */
export function simulateAttraction(
  magnets: Magnet[],
  shapeType: ShapeType,
  newMagnetId?: string // ID of the newly placed magnet
): { updatedMagnets: Magnet[]; movements: MagnetMovement[] } {
  if (magnets.length < 2) {
    return { updatedMagnets: magnets, movements: [] };
  }

  // Clone magnets for simulation
  const simMagnets = magnets.map(m => ({
    ...m,
    position: { ...m.position },
    originalPosition: { ...m.position },
  }));

  const movements: MagnetMovement[] = [];

  // Find the newly placed magnet
  const newMagnetIndex = newMagnetId 
    ? simMagnets.findIndex(m => m.id === newMagnetId)
    : simMagnets.length - 1; // Default to last magnet if not specified

  if (newMagnetIndex === -1) {
    return { updatedMagnets: magnets, movements: [] };
  }

  const newMagnet = simMagnets[newMagnetIndex];

  // Run physics simulation for multiple iterations
  // ONLY between the new magnet and other magnets within range
  for (let iter = 0; iter < GAME_CONFIG.PHYSICS_ITERATIONS; iter++) {
    for (let j = 0; j < simMagnets.length; j++) {
      if (j === newMagnetIndex) continue; // Skip self
      
      const otherMagnet = simMagnets[j];
      
      const dx = otherMagnet.position.x - newMagnet.position.x;
      const dy = otherMagnet.position.y - newMagnet.position.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // Only attract if within range and not already touching
      if (distance < GAME_CONFIG.ATTRACTION_RANGE && distance > GAME_CONFIG.CLUMP_THRESHOLD) {
        // Normalize direction
        const nx = dx / distance;
        const ny = dy / distance;
        
        // Calculate attraction force using inverse-square law
        const normalizedDist = distance / GAME_CONFIG.ATTRACTION_RANGE;
        const inverseSquare = 1 / (normalizedDist * normalizedDist + 0.1);
        const force = GAME_CONFIG.ATTRACTION_STRENGTH * inverseSquare * 0.15;
        
        // Apply force to both magnets (they move toward each other)
        const moveAmount = Math.min(force, distance * 0.3);
        
        newMagnet.position.x += nx * moveAmount;
        newMagnet.position.y += ny * moveAmount;
        otherMagnet.position.x -= nx * moveAmount;
        otherMagnet.position.y -= ny * moveAmount;
      }
      
      // If very close but not yet clumped, give a final pull to ensure they clump
      if (distance <= GAME_CONFIG.CLUMP_THRESHOLD * 1.5 && distance > GAME_CONFIG.CLUMP_THRESHOLD) {
        const nx = dx / distance;
        const ny = dy / distance;
        const snapForce = 3;
        
        newMagnet.position.x += nx * snapForce;
        newMagnet.position.y += ny * snapForce;
        otherMagnet.position.x -= nx * snapForce;
        otherMagnet.position.y -= ny * snapForce;
      }
    }
    
    // Constrain magnets to stay within shape
    newMagnet.position = constrainToShape(newMagnet.position, shapeType);
    for (const m of simMagnets) {
      m.position = constrainToShape(m.position, shapeType);
    }
  }

  // Record movements for any magnet that moved significantly
  for (const m of simMagnets) {
    const movedDistance = getDistance(m.originalPosition, m.position);
    if (movedDistance > 1) {
      movements.push({
        magnetId: m.id,
        fromPosition: m.originalPosition,
        toPosition: m.position,
      });
    }
  }

  // Create updated magnets array
  const updatedMagnets = simMagnets.map(m => ({
    id: m.id,
    position: m.position,
    playerId: m.playerId,
    placedAt: m.placedAt,
  }));

  return { updatedMagnets, movements };
}

/**
 * Find all magnets that are clumped together (touching)
 * Returns groups of clumped magnet IDs
 */
export function findClumpedMagnets(magnets: Magnet[]): string[][] {
  if (magnets.length < 2) return [];

  const clumpGroups: string[][] = [];
  const visited = new Set<string>();

  // For each magnet, find all connected magnets (touching)
  for (const magnet of magnets) {
    if (visited.has(magnet.id)) continue;

    const group: string[] = [];
    const queue: Magnet[] = [magnet];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current.id)) continue;

      visited.add(current.id);
      group.push(current.id);

      // Find all magnets touching this one
      for (const other of magnets) {
        if (visited.has(other.id)) continue;
        
        const distance = getDistance(current.position, other.position);
        if (distance <= GAME_CONFIG.CLUMP_THRESHOLD) {
          queue.push(other);
        }
      }
    }

    // Only consider it a clump if 2+ magnets are touching
    if (group.length >= 2) {
      clumpGroups.push(group);
    }
  }

  return clumpGroups;
}

/**
 * Check if placing a magnet at position would immediately touch existing magnets
 */
export function checkForClumping(
  newPosition: Position,
  existingMagnets: { id: string; position: Position }[],
  threshold: number = GAME_CONFIG.CLUMP_THRESHOLD
): string[] {
  const tooCloseMagnets: string[] = [];
  
  for (const magnet of existingMagnets) {
    const distance = getDistance(newPosition, magnet.position);
    if (distance < threshold) {
      tooCloseMagnets.push(magnet.id);
    }
  }
  
  return tooCloseMagnets;
}

// Export shape definitions for client sync
export const SHAPE_DEFINITIONS = {
  circle: CIRCLE_SHAPE,
  square: SQUARE_SHAPE,
  rectangle: RECTANGLE_SHAPE,
  triangle: TRIANGLE_SHAPE,
  diamond: DIAMOND_SHAPE,
  star: STAR_SHAPE,
  heart: HEART_SHAPE,
  cat: CAT_SHAPE,
  shark: SHARK_SHAPE,
  tree: TREE_SHAPE,
};
