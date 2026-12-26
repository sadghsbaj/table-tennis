export type Sky = "Sunny" | "Cloudy" | "Rain" | "Snow";

export interface TableOptions {
  weather: Sky | "Random";
  first: "Host" | "Guest" | "Random";
}

export interface PlayerCard {
  id: string;
  name: string;
  character?: string;
  status: "Online" | "In lobby" | "Playing" | "Reconnecting";
}

export interface SeatTicket {
  character?: string;
  opponent?: string;
  token: string;
  reportId: string;
  side: "home" | "away";
  weather: Sky;
}

export interface LobbyView {
  id: string;
  host: PlayerCard;
  guest?: PlayerCard;
  options: TableOptions;
  ready: boolean;
  outgoing?: PlayerCard;
  ticket?: SeatTicket;
}

export interface SocialState {
  me: PlayerCard;
  people: PlayerCard[];
  lobby?: LobbyView;
  invite?: { id: string; from: PlayerCard; options: TableOptions };
  notice?: string;
}

export type SocialAction = { type: "busy"; active: boolean }
  | { type: "character"; character: string }
  | { type: "create"; options: TableOptions }
  | { type: "accept" | "decline"; invitation: string }
  | { type: "invite"; lobby: string; player: string }
  | { type: "settings"; lobby: string; options: Partial<TableOptions> }
  | { type: "ready"; lobby: string; active: boolean; options: TableOptions }
  | { type: "cancel" | "leave" | "start" | "return"; lobby: string };
