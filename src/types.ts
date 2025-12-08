/**
 * ==========================================
 * MAGNET SHAPES - TYPE DEFINITIONS
 * ==========================================
 * Shared types for the game server
 */

// Available shape types that can be played on
export type ShapeType = 
  | 'circle' 
  | 'square' 
  | 'rectangle' 
  | 'triangle' 
  | 'diamond' 
  | 'star' 
  | 'heart'
  | 'cat' 
  | 'shark' 
  | 'tree';

// Position of a magnet on the canvas
export interface Position {
  x: number;
  y: number;
}

// A placed magnet with its owner
export interface Magnet {
  id: string;
  position: Position;
  playerId: string;
  placedAt: number; // timestamp
}

// Player in a game session
export interface Player {
  id: string;
  name: string;
  remainingMagnets: number;
  connected: boolean;
}

// Current state of a game session
export interface GameState {
  sessionId: string;
  shapeType: ShapeType;
  players: Player[];
  magnets: Magnet[];
  currentTurnPlayerId: string | null;
  status: 'waiting' | 'playing' | 'finished';
  winnerId: string | null;
  maxMagnetsPerPlayer: number;
  hostPlayerId: string; // The player who created the session (can start the game)
}

// ==========================================
// Magnet Movement for Animation
// ==========================================
export interface MagnetMovement {
  magnetId: string;
  fromPosition: Position;
  toPosition: Position;
}

// ==========================================
// WebSocket Message Types
// ==========================================

// Client -> Server messages
export type ClientMessage = 
  | { type: 'JOIN_SESSION'; sessionId: string; playerName: string }
  | { type: 'CREATE_SESSION'; playerName: string; shapeType: ShapeType }
  | { type: 'PLACE_MAGNET'; position: Position }
  | { type: 'LEAVE_SESSION' }
  | { type: 'START_GAME' };

// Server -> Client messages
export type ServerMessage =
  | { type: 'SESSION_CREATED'; sessionId: string; gameState: GameState }
  | { type: 'SESSION_JOINED'; gameState: GameState }
  | { type: 'PLAYER_JOINED'; player: Player; gameState: GameState }
  | { type: 'PLAYER_LEFT'; playerId: string; gameState: GameState }
  | { type: 'GAME_STARTED'; gameState: GameState }
  | { type: 'MAGNET_PLACED'; magnet: Magnet; movements: MagnetMovement[]; gameState: GameState }
  | { type: 'PLACEMENT_INVALID'; reason: string }
  | { type: 'MAGNETS_CLUMPED'; clumpedMagnets: Magnet[]; collectorPlayerId: string; magnetsCollected: number; gameState: GameState }
  | { type: 'TURN_CHANGED'; currentTurnPlayerId: string }
  | { type: 'GAME_OVER'; winnerId: string; winnerName: string }
  | { type: 'ERROR'; message: string };

// ==========================================
// Shape Definitions for Server-Side Validation
// ==========================================

// Circle shape definition
export interface CircleShape {
  type: 'circle';
  centerX: number;
  centerY: number;
  radius: number;
}

// Polygon shape definition (for complex shapes represented as polygons)
export interface PolygonShape {
  type: 'polygon';
  points: Position[];
}

// Shape union type
export type ShapeDefinition = CircleShape | PolygonShape;

// Configuration constants
export const GAME_CONFIG = {
  CANVAS_WIDTH: 800,
  CANVAS_HEIGHT: 600,
  MAX_PLAYERS: 4,
  MIN_PLAYERS_TO_START: 2,
  MAGNETS_PER_PLAYER: 10,
  CLUMP_THRESHOLD: 30,        // Distance at which magnets clump/touch (increased for easier clumping)
  MAGNET_RADIUS: 12,
  ATTRACTION_RANGE: 150,      // Distance at which magnets start attracting (increased)
  ATTRACTION_STRENGTH: 0.6,   // Base attraction strength (increased)
  PHYSICS_ITERATIONS: 15,     // Number of physics simulation steps (more for smoother attraction)
};
