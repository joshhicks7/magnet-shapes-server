/**
 * ==========================================
 * GAME SESSION
 * ==========================================
 * Manages the state and logic for a single game session
 * Handles player management, turn switching, magnetic physics, and win conditions
 */

import { v4 as uuidv4 } from 'uuid';
import {
  GameState,
  Player,
  Magnet,
  Position,
  ShapeType,
  MagnetMovement,
  GAME_CONFIG,
} from '../types';
import { 
  isPositionInsideShape, 
  simulateAttraction, 
  findClumpedMagnets 
} from './ShapeValidator';

// Result of placing a magnet
export interface PlacementResult {
  success: boolean;
  magnet?: Magnet;
  movements?: MagnetMovement[];
  clumpedMagnets?: Magnet[];
  magnetsCollected?: number;
  error?: string;
}

export class GameSession {
  private state: GameState;

  constructor(sessionId: string, shapeType: ShapeType, hostPlayerId: string) {
    this.state = {
      sessionId,
      shapeType,
      players: [],
      magnets: [],
      currentTurnPlayerId: null,
      status: 'waiting',
      winnerId: null,
      maxMagnetsPerPlayer: GAME_CONFIG.MAGNETS_PER_PLAYER,
      hostPlayerId,
    };
  }

  /**
   * Get current game state (deep copy)
   */
  getState(): GameState {
    return {
      ...this.state,
      players: this.state.players.map(p => ({ ...p })),
      magnets: this.state.magnets.map(m => ({ ...m, position: { ...m.position } })),
    };
  }

  /**
   * Add a new player to the session
   */
  addPlayer(playerId: string, playerName: string): Player | null {
    if (this.state.players.length >= GAME_CONFIG.MAX_PLAYERS) {
      return null;
    }

    if (this.state.players.find(p => p.id === playerId)) {
      return null;
    }

    const newPlayer: Player = {
      id: playerId,
      name: playerName,
      remainingMagnets: GAME_CONFIG.MAGNETS_PER_PLAYER,
      connected: true,
    };

    this.state.players.push(newPlayer);

    return newPlayer;
  }

  /**
   * Remove a player from the session
   */
  removePlayer(playerId: string): boolean {
    const playerIndex = this.state.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return false;

    this.state.players[playerIndex].connected = false;

    if (this.state.currentTurnPlayerId === playerId) {
      this.switchTurn();
    }

    const connectedPlayers = this.state.players.filter(p => p.connected);
    if (connectedPlayers.length === 0) {
      this.state.status = 'finished';
    } else if (connectedPlayers.length === 1 && this.state.status === 'playing') {
      this.state.winnerId = connectedPlayers[0].id;
      this.state.status = 'finished';
    }

    return true;
  }

  /**
   * Start the game (can only be called by host when enough players joined)
   */
  startGame(requestingPlayerId: string): { success: boolean; error?: string } {
    if (requestingPlayerId !== this.state.hostPlayerId) {
      return { success: false, error: 'Only the host can start the game' };
    }

    if (this.state.players.length < GAME_CONFIG.MIN_PLAYERS_TO_START) {
      return { success: false, error: `Need at least ${GAME_CONFIG.MIN_PLAYERS_TO_START} players to start` };
    }

    if (this.state.status !== 'waiting') {
      return { success: false, error: 'Game has already started' };
    }

    this.state.status = 'playing';
    this.state.currentTurnPlayerId = this.state.players[0].id;
    return { success: true };
  }

  /**
   * Check if a player is the host
   */
  isHost(playerId: string): boolean {
    return this.state.hostPlayerId === playerId;
  }

  private switchTurn(): void {
    const connectedPlayers = this.state.players.filter(p => p.connected && p.remainingMagnets > 0);
    
    if (connectedPlayers.length === 0) {
      this.determineWinner();
      return;
    }

    const currentIndex = connectedPlayers.findIndex(
      p => p.id === this.state.currentTurnPlayerId
    );

    const nextIndex = (currentIndex + 1) % connectedPlayers.length;
    this.state.currentTurnPlayerId = connectedPlayers[nextIndex].id;
  }

  private determineWinner(): void {
    const playerScores = this.state.players.map(p => ({
      id: p.id,
      magnetsPlaced: GAME_CONFIG.MAGNETS_PER_PLAYER - p.remainingMagnets,
    }));

    playerScores.sort((a, b) => b.magnetsPlaced - a.magnetsPlaced);
    
    if (playerScores.length > 0) {
      this.state.winnerId = playerScores[0].id;
    }
    this.state.status = 'finished';
  }

  /**
   * Place a magnet and simulate magnetic attraction
   * 
   * PHYSICS FLOW:
   * 1. Player places magnet at position
   * 2. NEW magnet attracts toward nearby magnets (not all magnets to each other)
   * 3. If any magnets clump (touch), the placing player collects ALL clumped magnets
   * 4. Collected magnets are added to the placing player's hand
   */
  placeMagnet(playerId: string, position: Position): PlacementResult {
    // Basic validation
    if (this.state.status !== 'playing') {
      return { success: false, error: 'Game is not in progress' };
    }

    if (this.state.currentTurnPlayerId !== playerId) {
      return { success: false, error: 'Not your turn' };
    }

    const player = this.state.players.find(p => p.id === playerId);
    if (!player) {
      return { success: false, error: 'Player not found' };
    }

    if (player.remainingMagnets <= 0) {
      return { success: false, error: 'No magnets remaining' };
    }

    // Check if position is inside the shape
    if (!isPositionInsideShape(position, this.state.shapeType)) {
      return { success: false, error: 'Magnet must be placed inside the shape' };
    }

    // Create the new magnet
    const newMagnet: Magnet = {
      id: uuidv4(),
      position: { ...position },
      playerId,
      placedAt: Date.now(),
    };

    // Add the new magnet to the board
    this.state.magnets.push(newMagnet);
    player.remainingMagnets--;

    // ==========================================
    // MAGNETIC ATTRACTION SIMULATION
    // ==========================================
    // Only simulate attraction between the NEW magnet and nearby magnets
    // Existing magnets don't attract to each other on subsequent placements
    const { updatedMagnets, movements } = simulateAttraction(
      this.state.magnets,
      this.state.shapeType,
      newMagnet.id  // Pass the new magnet's ID
    );

    // Update magnet positions after attraction
    this.state.magnets = updatedMagnets;

    // ==========================================
    // CLUMPING DETECTION
    // ==========================================
    // Find any groups of magnets that are now touching
    const clumpGroups = findClumpedMagnets(this.state.magnets);

    if (clumpGroups.length > 0) {
      // Collect all clumped magnets - the placing player gets them ALL
      const allClumpedIds = new Set<string>();
      for (const group of clumpGroups) {
        for (const id of group) {
          allClumpedIds.add(id);
        }
      }

      // Get the clumped magnet objects before removing them
      const clumpedMagnets = this.state.magnets.filter(m => allClumpedIds.has(m.id));
      
      // Remove clumped magnets from the board
      this.state.magnets = this.state.magnets.filter(m => !allClumpedIds.has(m.id));

      // Add ALL clumped magnets to the placing player's hand
      const magnetsCollected = clumpedMagnets.length;
      player.remainingMagnets += magnetsCollected;

      // Switch turn
      this.switchTurn();

      return {
        success: true,
        magnet: newMagnet,
        movements,
        clumpedMagnets,
        magnetsCollected,
      };
    }

    // ==========================================
    // WIN CONDITION CHECK
    // ==========================================
    if (player.remainingMagnets === 0) {
      this.state.winnerId = playerId;
      this.state.status = 'finished';
      return { success: true, magnet: newMagnet, movements };
    }

    // Switch to next player's turn
    this.switchTurn();

    return { success: true, magnet: newMagnet, movements };
  }

  getPlayer(playerId: string): Player | undefined {
    return this.state.players.find(p => p.id === playerId);
  }

  canJoin(): boolean {
    return (
      this.state.status === 'waiting' &&
      this.state.players.length < GAME_CONFIG.MAX_PLAYERS
    );
  }

  getSessionId(): string {
    return this.state.sessionId;
  }

  isFinished(): boolean {
    return this.state.status === 'finished';
  }
}
