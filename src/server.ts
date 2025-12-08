/**
 * ==========================================
 * MAGNET SHAPES - WEBSOCKET SERVER
 * ==========================================
 * Main entry point for the multiplayer game server
 * Handles WebSocket connections, routing, and session management
 */

import { WebSocketServer, WebSocket } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import { ClientMessage, ServerMessage, ShapeType, GAME_CONFIG } from './types';
import { GameSession } from './game/GameSession';
import { SHAPE_DEFINITIONS } from './game/ShapeValidator';

// ==========================================
// SERVER CONFIGURATION
// ==========================================
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;

// ==========================================
// GAME STATE MANAGEMENT
// ==========================================
const sessions: Map<string, GameSession> = new Map();
const clientInfo: Map<WebSocket, { playerId: string; sessionId: string | null }> = new Map();

// ==========================================
// WEBSOCKET SERVER SETUP
// ==========================================
const wss = new WebSocketServer({ port: PORT });

console.log(`🧲 Magnet Shapes Server running on port ${PORT}`);
console.log(`📐 Available shapes: ${Object.keys(SHAPE_DEFINITIONS).join(', ')}`);
console.log(`👥 Max players per session: ${GAME_CONFIG.MAX_PLAYERS}`);
console.log(`🔢 Magnets per player: ${GAME_CONFIG.MAGNETS_PER_PLAYER}`);
console.log(`🧲 Attraction range: ${GAME_CONFIG.ATTRACTION_RANGE}px`);

function sendToClient(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function broadcastToSession(sessionId: string, message: ServerMessage, excludeWs?: WebSocket): void {
  clientInfo.forEach((info, ws) => {
    if (info.sessionId === sessionId && ws !== excludeWs) {
      sendToClient(ws, message);
    }
  });
}

function handleCreateSession(ws: WebSocket, playerName: string, shapeType: ShapeType): void {
  const clientData = clientInfo.get(ws);
  if (!clientData) return;

  const validShapes = ['circle', 'square', 'rectangle', 'triangle', 'diamond', 'star', 'heart', 'cat', 'shark', 'tree'];
  if (!validShapes.includes(shapeType)) {
    sendToClient(ws, { type: 'ERROR', message: 'Invalid shape type' });
    return;
  }

  const sessionId = uuidv4().substring(0, 8).toUpperCase();
  const session = new GameSession(sessionId, shapeType, clientData.playerId);
  
  const player = session.addPlayer(clientData.playerId, playerName);
  if (!player) {
    sendToClient(ws, { type: 'ERROR', message: 'Failed to create session' });
    return;
  }

  sessions.set(sessionId, session);
  clientData.sessionId = sessionId;

  console.log(`📝 Session ${sessionId} created by ${playerName} (${shapeType} shape)`);

  sendToClient(ws, {
    type: 'SESSION_CREATED',
    sessionId,
    gameState: session.getState(),
  });
}

function handleJoinSession(ws: WebSocket, sessionId: string, playerName: string): void {
  const clientData = clientInfo.get(ws);
  if (!clientData) return;

  const session = sessions.get(sessionId.toUpperCase());
  if (!session) {
    sendToClient(ws, { type: 'ERROR', message: 'Session not found' });
    return;
  }

  if (!session.canJoin()) {
    sendToClient(ws, { type: 'ERROR', message: 'Session is full or already started' });
    return;
  }

  const player = session.addPlayer(clientData.playerId, playerName);
  if (!player) {
    sendToClient(ws, { type: 'ERROR', message: 'Failed to join session' });
    return;
  }

  clientData.sessionId = sessionId.toUpperCase();

  console.log(`👋 ${playerName} joined session ${sessionId}`);

  sendToClient(ws, {
    type: 'SESSION_JOINED',
    gameState: session.getState(),
  });

  broadcastToSession(sessionId.toUpperCase(), {
    type: 'PLAYER_JOINED',
    player,
    gameState: session.getState(),
  }, ws);

  if (session.getState().status === 'playing') {
    broadcastToSession(sessionId.toUpperCase(), {
      type: 'GAME_STARTED',
      gameState: session.getState(),
    });
  }
}

function handlePlaceMagnet(ws: WebSocket, position: { x: number; y: number }): void {
  const clientData = clientInfo.get(ws);
  if (!clientData || !clientData.sessionId) {
    sendToClient(ws, { type: 'ERROR', message: 'Not in a session' });
    return;
  }

  const session = sessions.get(clientData.sessionId);
  if (!session) {
    sendToClient(ws, { type: 'ERROR', message: 'Session not found' });
    return;
  }

  // Attempt to place the magnet (includes physics simulation)
  const result = session.placeMagnet(clientData.playerId, position);
  const gameState = session.getState();

  if (!result.success) {
    sendToClient(ws, {
      type: 'PLACEMENT_INVALID',
      reason: result.error || 'Invalid placement',
    });
    return;
  }

  // Successful placement - broadcast to all players
  if (result.magnet) {
    // Send magnet placed with movement animations
    broadcastToSession(clientData.sessionId, {
      type: 'MAGNET_PLACED',
      magnet: result.magnet,
      movements: result.movements || [],
      gameState,
    });

    // If clumping occurred, send clump notification
    if (result.clumpedMagnets && result.clumpedMagnets.length > 0) {
      const player = session.getPlayer(clientData.playerId);
      broadcastToSession(clientData.sessionId, {
        type: 'MAGNETS_CLUMPED',
        clumpedMagnets: result.clumpedMagnets,
        collectorPlayerId: clientData.playerId,
        magnetsCollected: result.magnetsCollected || 0,
        gameState,
      });
      
      console.log(`🧲 ${player?.name} collected ${result.magnetsCollected} magnets from clumping!`);
    }

    // Check for game over
    if (gameState.status === 'finished' && gameState.winnerId) {
      const winner = session.getPlayer(gameState.winnerId);
      broadcastToSession(clientData.sessionId, {
        type: 'GAME_OVER',
        winnerId: gameState.winnerId,
        winnerName: winner?.name || 'Unknown',
      });
      console.log(`🏆 Game ${clientData.sessionId} won by ${winner?.name}`);
    } else if (gameState.currentTurnPlayerId) {
      broadcastToSession(clientData.sessionId, {
        type: 'TURN_CHANGED',
        currentTurnPlayerId: gameState.currentTurnPlayerId,
      });
    }
  }
}

function handleStartGame(ws: WebSocket): void {
  const clientData = clientInfo.get(ws);
  if (!clientData || !clientData.sessionId) {
    sendToClient(ws, { type: 'ERROR', message: 'Not in a session' });
    return;
  }

  const session = sessions.get(clientData.sessionId);
  if (!session) {
    sendToClient(ws, { type: 'ERROR', message: 'Session not found' });
    return;
  }

  const result = session.startGame(clientData.playerId);
  if (!result.success) {
    sendToClient(ws, { type: 'ERROR', message: result.error || 'Failed to start game' });
    return;
  }

  console.log(`🎮 Game started in session ${clientData.sessionId}`);

  broadcastToSession(clientData.sessionId, {
    type: 'GAME_STARTED',
    gameState: session.getState(),
  });
}

function handleLeaveSession(ws: WebSocket): void {
  const clientData = clientInfo.get(ws);
  if (!clientData || !clientData.sessionId) return;

  const session = sessions.get(clientData.sessionId);
  if (!session) return;

  const player = session.getPlayer(clientData.playerId);
  session.removePlayer(clientData.playerId);

  console.log(`👋 ${player?.name || 'Player'} left session ${clientData.sessionId}`);

  broadcastToSession(clientData.sessionId, {
    type: 'PLAYER_LEFT',
    playerId: clientData.playerId,
    gameState: session.getState(),
  });

  const gameState = session.getState();
  if (gameState.status === 'finished' && gameState.winnerId) {
    const winner = session.getPlayer(gameState.winnerId);
    broadcastToSession(clientData.sessionId, {
      type: 'GAME_OVER',
      winnerId: gameState.winnerId,
      winnerName: winner?.name || 'Unknown',
    });
  }

  clientData.sessionId = null;

  if (session.getState().players.every(p => !p.connected)) {
    sessions.delete(session.getSessionId());
    console.log(`🗑️ Session ${session.getSessionId()} cleaned up (empty)`);
  }
}

function handleMessage(ws: WebSocket, data: string): void {
  try {
    const message: ClientMessage = JSON.parse(data);

    switch (message.type) {
      case 'CREATE_SESSION':
        handleCreateSession(ws, message.playerName, message.shapeType);
        break;

      case 'JOIN_SESSION':
        handleJoinSession(ws, message.sessionId, message.playerName);
        break;

      case 'PLACE_MAGNET':
        handlePlaceMagnet(ws, message.position);
        break;

      case 'START_GAME':
        handleStartGame(ws);
        break;

      case 'LEAVE_SESSION':
        handleLeaveSession(ws);
        break;

      default:
        sendToClient(ws, { type: 'ERROR', message: 'Unknown message type' });
    }
  } catch (error) {
    console.error('Error handling message:', error);
    sendToClient(ws, { type: 'ERROR', message: 'Invalid message format' });
  }
}

// ==========================================
// CONNECTION HANDLERS
// ==========================================

wss.on('connection', (ws: WebSocket) => {
  const playerId = uuidv4();
  clientInfo.set(ws, { playerId, sessionId: null });

  console.log(`🔌 Player connected: ${playerId.substring(0, 8)}`);

  ws.on('message', (data: Buffer) => {
    handleMessage(ws, data.toString());
  });

  ws.on('close', () => {
    const clientData = clientInfo.get(ws);
    if (clientData) {
      console.log(`🔌 Player disconnected: ${clientData.playerId.substring(0, 8)}`);
      
      if (clientData.sessionId) {
        handleLeaveSession(ws);
      }
    }
    clientInfo.delete(ws);
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================

process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  wss.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down server...');
  wss.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});
