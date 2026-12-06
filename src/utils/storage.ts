import { DEFAULT_CUSTOMIZATION, type BoardCustomization } from '../shared/chessTypes';

const CUSTOMIZATION_KEY = 'crown_square_board_customization_v1';
const PLAYER_NAME_KEY = 'crown_square_player_name_v1';
const SESSION_KEY = 'crown_square_room_session_v1';
const VARIANT_SESSION_KEY = 'crown_square_variant_session_v1';

export interface StoredRoomSession {
  code: string;
  playerToken: string;
}

export function loadCustomization(): BoardCustomization {
  try {
    const raw = window.localStorage.getItem(CUSTOMIZATION_KEY);
    if (!raw) return DEFAULT_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<BoardCustomization>;
    return {
      ...DEFAULT_CUSTOMIZATION,
      ...parsed,
    };
  } catch {
    return DEFAULT_CUSTOMIZATION;
  }
}

export function saveCustomization(customization: BoardCustomization): void {
  try {
    window.localStorage.setItem(CUSTOMIZATION_KEY, JSON.stringify(customization));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPlayerName(): string {
  try {
    return window.localStorage.getItem(PLAYER_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    window.localStorage.setItem(PLAYER_NAME_KEY, name);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadRoomSession(): StoredRoomSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (parsed.code && parsed.playerToken) {
      return { code: parsed.code, playerToken: parsed.playerToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRoomSession(session: StoredRoomSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_KEY);
    } else {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadVariantSession(): StoredRoomSession | null {
  try {
    const raw = window.localStorage.getItem(VARIANT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (parsed.code && parsed.playerToken) {
      return { code: parsed.code, playerToken: parsed.playerToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveVariantSession(session: StoredRoomSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(VARIANT_SESSION_KEY);
    } else {
      window.localStorage.setItem(VARIANT_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}
