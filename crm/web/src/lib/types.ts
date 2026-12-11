export type Stage = {
  key: string;
  name: string;
  description: string;
  position: number;
  color: string;
};

export type Contact = {
  contact_id: string;
  phone: string | null;
  name: string | null;
  email: string | null;
  created_at: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_direction: "in" | "out" | null;
  stage: string;
  stage_reason: string | null;
  stage_changed_at: string | null;
  ai_paused: boolean;
  needs_human: boolean;
  summary: string | null;
  tags: string[];
  notes: string | null;
  unread_count: number;
  is_test: boolean;
};

export type Message = {
  id: number;
  wa_message_id: string | null;
  contact_id: string;
  direction: "in" | "out";
  sender: "customer" | "ai" | "human" | "system" | null;
  type: string;
  body: string | null;
  media_path: string | null;
  media_mime: string | null;
  media_name: string | null;
  media_size: number | null;
  transcript: string | null;
  status: string | null;
  error: string | null;
  meta: Record<string, unknown> | null;
  created_at: string;
};

export type ContactEvent = {
  id: number;
  contact_id: string;
  kind: "stage" | "note" | "handoff" | "ai_paused" | "ai_resumed" | "update";
  from_stage: string | null;
  to_stage: string | null;
  detail: string | null;
  actor: "ai" | "human" | "system";
  created_at: string;
};

export type Settings = {
  id: number;
  system_prompt: string;
  model: string;
  media_model: string;
  updated_at: string;
  phone_number_id: string | null;
};
