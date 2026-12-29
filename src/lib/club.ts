export type ClubEvent = {
  id: string;
  name: string;
  at: number;
  message: string;
  guide: string;
  kind: "created" | "joined" | "post" | "finished";
};
export type ClubView = {
  events: ClubEvent[];
  temporary: boolean;
  code: string;
};
