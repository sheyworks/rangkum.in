export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptionResult {
  text: string;
  language: string | null;
  duration: number | null;
  segments: TranscriptSegment[];
}

export interface ActionItem {
  pic: string;
  task: string;
  deadline: string;
}

export interface MeetingSummary {
  title: string;
  overview: string;
  key_points: string[];
  conclusions: string[];
  action_items: ActionItem[];
  follow_up_draft: string;
  language: string;
}

export interface PipelineResult {
  title: string;
  transcript: TranscriptionResult | null;
  summary: MeetingSummary;
}
