/**
 * QCI Open Event flow v6: request bodies and the JSON views the backend returns.
 * Generated from ciel_backend src/quick-work/open-event/qci-v6.util.ts + qci-v6.dto.ts — keep in sync.
 * Every route answers `{ success: true, data: <view> }`; errors carry `message`, `errors: [{ field, message }]`
 * on validation failures and `code` on a refused scan.
 */

export type QciV6Stage =
  | 'draft'
  | 'endorse'
  | 'open'
  | 'live'
  | 'close'
  | 'faculty'
  | 'host'
  | 'ciel'
  | 'approved';

export type QciOrgRole = 'host' | 'partner';

export type QciOrgStatus = '' | 'confirmed' | 'change' | 'no';

export type QciTimeMode = 'same' | 'own';

export type QciScanBlock =
  | 'expired'
  | 'fake'
  | 'other'
  | 'join'
  | 'unknown'
  | 'single';

export type QciV6CheckInMode = 'qr' | 'manual' | 'same' | 'leadmiss' | '';

export type QciV6CheckOutMode = 'qr' | 'typed' | 'marshal' | 'auto' | '';

export type QciV6Status =
  | 'reg'
  | 'onsite'
  | 'left'
  | 'noshow'
  | 'noout'
  | 'verified'
  | 'flagged'
  | 'cleared'
  | 'rejected';

export type QciV6ReminderKey = 'dayBefore' | 'inOpen' | 'inLast' | 'outLast';

export type QciV6OrgDto = {
  role: QciOrgRole;
  name: string;
  contact: string;
  email: string;
  phone?: string;
};
export type QciV6SdgItemDto = {
  n: number;
  strength: string;
  target: string;
  quote: string;
  why: string;
};
/** The analyser reading the lead's browser produced (keyword engine; no AI on the server). */
export type QciV6SdgAnalysisDto = {
  engine: string;
  readAt: string;
  
  
  
  items: QciV6SdgItemDto[];
};
/** Create or save a draft: every field optional; the full check runs on send. */
export type SaveQciV6Dto = {
  activityType?: string;
  activityTypeOther?: string;
  title?: string;
  /** What will happen, and who it will help (40 to 800 characters on send). */
  description?: string;
  
  
  
  
  sdgs?: number[];

  /** { "15": "How the event contributes to SDG 15" } */
  sdgWhy?: Record<string, string>;
  
  
  
  sdgAnalysis?: QciV6SdgAnalysisDto | null;

  eventDate?: string;
  startTime?: string;
  endTime?: string;
  online?: boolean;
  location?: string;
  /** "lat,lng" or a full Google Maps link (read into "lat,lng"). */
  locationPin?: string;
  radiusMeters?: number;
  capacity?: number;
  audience?: 'university' | 'any';
  breakMinutes?: number;
  timeMode?: QciTimeMode;
  checkInOpensBefore?: number;
  checkInClosesAfter?: number;
  
  
  
  orgs?: QciV6OrgDto[];

  facultyName?: string;
  facultyEmail?: string;
};
/** Faculty (or CIEL PK after 96 hours) before the event: approve, or send back with a note. */
export type QciV6DecisionDto = {
  decision: 'approve' | 'return';
  note?: string;
  /** The "I have checked" box (not enforced by the server). */
  confirm?: boolean;
};
/**
 * The faculty email link. Before the event it approves or returns the event; once the report is in,
 * it reviews the report (the lead's attendance and individual rejections may be sent with it).
 */
export type QciV6ApproveLinkDto = QciV6DecisionDto & {
  leadAttendance?:
    | 'accepted'
    | 'rejected'
    | '';

  /** Registration ids the faculty member does not credit (review step only). */
  
  
  reject?: string[];
};
export type QciV6ChangeDetailsDto = {
  eventDate: string;
  startTime: string;
  endTime: string;
  location: string;
  locationPin?: string;
};
export type QciV6OrgContactDto = {
  contact: string;
  email: string;
};
export type QciV6GpsDto = {
  lat: number;
  lng: number;
  accuracy?: number;
};
export type QciV6SelfieDto = {
  /** The S3 key from `POST /quick-work/qci/:id/photo/presign` (kind: selfie). */
  key: string;
  /** SHA-256 of the picture, computed by the browser (spots one selfie used twice). */
  hash: string;
};
export type QciV6CheckInDto = {
  /** Campus: one scanned QR text. Online: two, from two different 10-second slots. */
  
  
  
  scans?: string[];

  /** Online only: "I joined the session on this same phone" (no QR). */
  sameDevice?: boolean;
  /** The ticket from `POST /quick-work/qci/:id/scan` (the QR was checked when the camera read it). */
  ticket?: string;

  selfie: QciV6SelfieDto;

  gps?: QciV6GpsDto;

  /** A stable install id for this phone (stored only as a one-way hash). */
  deviceId: string;
};
export type QciV6CheckOutDto = {
  scan?: string;
  /** The ticket from `POST /quick-work/qci/:id/scan` with purpose 'out'. */
  ticket?: string;
  gps?: QciV6GpsDto;
};
export type QciV6LeaveTimeDto = {
  
  time: string;
};
export type QciV6MarkPresentDto = {
  /** The S3 key from `POST /quick-work/qci/:id/photo/presign` (kind: mark). */
  photoKey: string;
  gps?: QciV6GpsDto;
};
export type QciV6LeftDto = {
  undo?: boolean;
};
export type QciV6MarshalDto = {
  on: boolean;
};
export type QciV6AnnounceDto = {
  text: string;
  to?:
    | 'all'
    | 'onsite'
    | 'notin';
};
export type QciV6ReminderSettingsDto = {
  dayBefore?: boolean;
  inOpen?: boolean;
  inLast?: boolean;
  outLast?: boolean;
};
export type QciV6EvidenceDto = {
  /** The `publicUrl` returned by the evidence presign (stored without a signature). */
  url: string;
  name: string;
  
  type: string;
  size: number;
  caption: string;
};
export type SaveQciV6ReportDto = {
  summary?: string;
  sdgWhy?: Record<string, string>;
  
  
  peopleTarget?: number | null;
  
  
  peopleReached?: number | null;
  
  
  visibility?: string;
  
  
  
  evidence?: QciV6EvidenceDto[];

  consent?: boolean;
  honest?: boolean;
};
export type QciV6EvidencePresignDto = {
  filename: string;
  contentType: string;
  size: number;
};
export type QciV6PhotoPresignDto = {
  kind: 'selfie' | 'mark';
  contentType: string;
  size: number;
};
export type QciV6FlagDto = {
  decision: 'approved' | 'rejected' | '';
  reason?: string;
};
export type QciV6RegisterDto = {
  consent: boolean;
  whatsapp?: boolean;
  publicPhoto?: boolean;
};
export type QciV6OrgAnswerDto = {
  answer: 'confirm' | 'change' | 'no';
  how?: string;
  detailsOk?: boolean;
  note?: string;
};
export type QciV6HeadcountDto = {
  headcount: number;
};
export type QciV6LeadAttendanceDto = {
  decision: 'accepted' | 'rejected' | '';
};
export type QciV6RejectDto = {
  reject: boolean;
};
export type QciV6PhoneConfirmDto = {
  how: string;
  note?: string;
};
export type QciV6EmailDto = {
  email: string;
};
export type QciV6EmailCodeDto = {
  email: string;
  
  code: string;
};
/* ============================================================================================
   Views (what the API returns). ISO strings for instants; "HH:MM" 24-hour for times of day;
   `*Text` fields are ready-to-show 12-hour wording.
   ============================================================================================ */


export type QciV6Role = 'lead' | 'student' | 'faculty' | 'ciel' | 'org';

/** Stage as every screen shows it. */
export type QciV6StageInfo = {
  stage: QciV6Stage;
  stageLabel: string;
  stagePill: string;
  /** 0–6 on the six-stop trail (Create, Approve, Register, Check in, Report, Publish). */
  trackIndex: number;
  /** Approved and every organisation confirmed (or none named). */
  published: boolean;
  /** Approved but some organisation has not confirmed yet. */
  onHold: boolean;
  publishedAt: string | null;
};

export type QciV6WindowView = {
  /** Minutes of the event day. */
  s: number;
  e: number;
  inOpen: number;
  inClose: number;
  startsAt: string | null;
  endsAt: string | null;
  checkInOpensAt: string | null;
  checkInClosesAt: string | null;
  startText: string;
  endText: string;
  inOpenText: string;
  inCloseText: string;
  /** "Students scan once, between …" / "Students can scan in any time from …". */
  line: string;
  /** Same time: minutes everyone who scans in on time gets (null for come and go). */
  fullMinutes: number | null;
  /** "You get 2 h 30 min of service hours" / "You get the time you spend". */
  hoursText: string;
};

/** Event facts. Emails and the pin only in views for the lead, faculty and CIEL PK. */
export type QciV6EventFields = {
  id: string;
  flowVersion: 'v6';
  joinCode: string | null;
  /** `${FRONTEND_URL}/qci/join/${joinCode}` (the registration link / printable QR). */
  joinUrl: string | null;
  title: string;
  activityType: string;
  activityTypeOther: string;
  description: string;
  sdgs: number[];
  sdgWhy: Record<string, string>;
  eventDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  timeMode: QciTimeMode;
  timeModeLabel: string;
  online: boolean;
  location: string;
  radiusMeters: number;
  capacity: number;
  audience: 'university' | 'any';
  audienceLabel: string;
  checkInOpensBefore: number;
  checkInClosesAfter: number;
  university: string;
  department: string;
  leadName: string;
  facultyName: string;
  /** Lead, faculty, CIEL PK only. */
  locationPin?: string;
  facultyEmail?: string;
  leadStudentId?: string;
  sdgAnalysis?: {
    engine: string;
    readAt: string;
    items: Array<{
      n: number;
      strength: string;
      target: string;
      quote: string;
      why: string;
    }>;
  } | null;
};

export type QciV6OrgRow = {
  id: string;
  role: QciOrgRole;
  roleLabel: string;
  name: string;
  contact: string;
  /** Lead, faculty and CIEL PK (who named or check them). */
  email: string;
  /** WhatsApp number: CIEL PK and the lead who typed it (null for everyone else). */
  phone: string | null;
  status: QciOrgStatus;
  statusLabel: string;
  how: string;
  note: string;
  /** '' | contact (through their link) | ciel (recorded by CIEL PK by phone). */
  answeredBy: string;
  answeredAt: string | null;
  askedAt: string | null;
  /** 48 h after the ask (reminder), 96 h (CIEL PK may phone). Null until asked. */
  remindAt: string | null;
  escalateAt: string | null;
  reminded: boolean;
  escalated: boolean;
  /** This organisation gives the headcount after faculty review. */
  isHeadcountOrg: boolean;
  /** Lead actions. */
  canChangeDetails: boolean;
  canCorrectContact: boolean;
  canRemind: boolean;
  canRemove: boolean;
  /** CIEL PK: "They confirmed by phone" (96 h after the ask, status not confirmed / not "no"). */
  canPhoneConfirm: boolean;
};

export type QciV6Timers = {
  faculty: {
    sentAt: string | null;
    remindAt: string | null;
    escalateAt: string | null;
    /** 48 h passed without a decision (a reminder went to faculty). */
    reminded: boolean;
    /** 96 h passed: CIEL PK may approve or send back instead. */
    escalated: boolean;
  };
  headcount: {
    orgId: string | null;
    orgName: string;
    /** 7 days after faculty approval. */
    deadline: string | null;
    status: '' | 'confirmed' | 'noreply';
  };
};

export type QciV6RosterRow = {
  id: string;
  name: string;
  studentId: string;
  department: string;
  university: string;
  isLead: boolean;
  walkIn: boolean;
  marshal: boolean;
  /** registered | cancelled */
  registration: string;
  status: QciV6Status;
  statusLabel: string;
  /** Pill text: "Checked out 11:40 AM", "Left early 11:10 AM", "Hours credited", … */
  pill: string;
  flags: string[];
  minutes: number;
  minutesText: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  inText: string;
  outText: string;
  checkInMode: QciV6CheckInMode;
  checkOutMode: QciV6CheckOutMode;
  gpsOk: boolean | null;
  distanceM: number | null;
  outGpsOk: boolean | null;
  /** Signed (1 hour) links; '' when none. */
  selfieUrl: string;
  markPhotoUrl: string;
  /** Who marked them present by hand ('' otherwise). */
  markedBy: string;
  leadDecision: '' | 'approved' | 'rejected';
  clearReason: string;
  facultyRejected: boolean;
  /** Come and go: asked "What time did you leave?" and not answered yet. */
  leaveAsked: boolean;
  publicPhotoOk: boolean;
  inSample: boolean;
  registeredAt: string;
  creditedMinutes: number;
  creditNote: string;
};

export type QciV6Stats = {
  registered: number;
  capacity: number;
  spotsLeft: number;
  checkedIn: number;
  onsite: number;
  left: number;
  noshow: number;
  noout: number;
  verified: number;
  flagged: number;
  cleared: number;
  rejected: number;
  walkIns: number;
  marshals: number;
  manual: number;
  /** Students whose hours count (after the event). */
  credited: number;
  minutes: number;
  minutesText: string;
};

export type QciV6Blocked = {
  total: number;
  byReason: Array<{ code: QciScanBlock; label: string; count: number }>;
  /** "3 old photo or screenshot, 1 QR from another event" ('' when none). */
  line: string;
};

export type QciV6ManualMarks = {
  cap: number;
  markers: Array<{ userId: string; name: string; count: number }>;
};

export type QciV6ReminderRow = {
  key: QciV6ReminderKey;
  title: string;
  body: string;
  /** "The evening before, 6:00 PM", "9:30 AM, when check-in opens", … */
  when: string;
  dueAt: string | null;
  audience: 'all' | 'notin' | 'onsite';
  audienceLabel: string;
  on: boolean;
  sent: boolean;
  canSendNow: boolean;
  /** Students it would go to now. */
  count: number;
};

export type QciV6PresenceCheckRow = {
  id: string;
  at: string;
  answered: number;
  of: number;
};

export type QciV6ReportView = {
  summary: string;
  sdgWhy: Record<string, string>;
  peopleTarget: number | null;
  peopleReached: number | null;
  visibility: string;
  evidence: Array<{
    url: string;
    /** Signed link (1 hour). */
    view: string;
    name: string;
    type: string;
    size: number;
    caption: string;
  }>;
  consent: boolean;
  honest: boolean;
  submittedAt: string | null;
  facultyApprovedAt: string | null;
  cielApprovedAt: string | null;
  /** Flagged students the lead has not cleared or rejected yet. */
  pendingFlags: number;
  /** Come and go: students asked for their leaving time who have not answered. */
  noScanOut: number;
  /** Students who agreed to a public selfie. */
  publicPhotos: number;
};

export type QciV6HistoryLine = {
  action: string;
  at: string;
  who: string;
  text: string;
  note: string;
};

export type QciV6HeadcountCheck = {
  status: '' | 'confirmed' | 'noreply' | 'none';
  orgName: string;
  headcount: number | null;
  checkedIn: number;
  diff: number | null;
  sharePct: number | null;
  within: boolean | null;
  text: string;
};

export type QciV6Signal = { label: string; count: number; of: number };

export type QciV6Exception = {
  flag: string;
  students: number;
  cleared: number;
  notCredited: number;
};

/** Common to the lead, faculty and CIEL PK views. */
export type QciV6DeskBase = QciV6StageInfo & {
  role: QciV6Role;
  event: QciV6EventFields;
  orgs: QciV6OrgRow[];
  timers: QciV6Timers;
  window: QciV6WindowView;
  roster: QciV6RosterRow[];
  stats: QciV6Stats;
  blocked: QciV6Blocked;
  manualMarks: QciV6ManualMarks;
  presenceChecks: QciV6PresenceCheckRow[];
  report: QciV6ReportView | null;
  returnNote: string;
  /** '' | faculty | ciel */
  returnBy: string;
  /** '' | faculty | ciel */
  endorsedBy: string;
  leadAttendance: '' | 'accepted' | 'rejected';
  /** The lead has a flag, so faculty must accept or reject the lead's attendance. */
  leadNeedsDecision: boolean;
  sample: string[];
  exceptions: QciV6Exception[];
  headcount: number | null;
  headcountStatus: '' | 'confirmed' | 'noreply';
  quickWorkLogId: string | null;
  history: QciV6HistoryLine[];
};

export type QciV6LeadView = QciV6DeskBase & {
  role: 'lead';
  reminders: QciV6ReminderRow[];
  presenceLeft: number;
  /** The lead's own registration (they check in like everyone else). */
  me: {
    regId: string | null;
    checkedIn: boolean;
    checkInAt: string | null;
    checkOutAt: string | null;
  };
  can: {
    edit: boolean;
    send: boolean;
    withdraw: boolean;
    delete: boolean;
    changeDetails: boolean;
    showQr: boolean;
    end: boolean;
    presenceCheck: boolean;
    announce: boolean;
    writeReport: boolean;
    submit: boolean;
  };
};

export type QciV6FacultyView = QciV6DeskBase & {
  role: 'faculty';
  can: {
    approve: boolean;
    review: boolean;
  };
};

export type QciV6CielView = QciV6DeskBase & {
  role: 'ciel';
  headcountCheck: QciV6HeadcountCheck;
  signals: QciV6Signal[];
  /** Why this event needs CIEL PK now ("Faculty silent 96 h", "… silent 96 h", "Final approval"). */
  needsCiel: string[];
  can: {
    approveEvent: boolean;
    final: boolean;
  };
  /** Final approval is blocked while an organisation says it is not involved (the message). */
  finalBlockedBy: string | null;
};

export type QciV6Card = QciV6StageInfo & {
  id: string;
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  location: string;
  online: boolean;
  timeMode: QciTimeMode;
  joinCode: string | null;
  capacity: number;
  registered: number;
  checkedIn: number;
  /** joined list only: the student's own status on the event. */
  myStatus: QciV6Status | null;
};

export type QciV6FacultyCard = QciV6Card & {
  leadName: string;
  department: string;
  needsAction: boolean;
};

export type QciV6AdminCard = QciV6Card & {
  leadName: string;
  facultyName: string;
  university: string;
  needsCiel: string[];
};

export type QciV6InboxItem = {
  title: string;
  message: string;
  at: string;
};

/** A student's own registration (the pass). */
export type QciV6MyRegistration = {
  id: string;
  status: QciV6Status;
  statusLabel: string;
  isLead: boolean;
  walkIn: boolean;
  marshal: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  checkInMode: QciV6CheckInMode;
  checkOutMode: QciV6CheckOutMode;
  minutes: number;
  minutesText: string;
  flags: string[];
  /** Come and go: asked for the leaving time and not answered. */
  leaveAsked: boolean;
  /** May send or correct the leaving time now. */
  canLeaveTime: boolean;
  whatsapp: boolean;
  publicPhotoOk: boolean;
  creditedMinutes: number;
  creditNote: string;
};

export type QciV6JoinView = QciV6StageInfo & {
  role: 'student';
  event: QciV6EventFields;
  window: QciV6WindowView;
  registered: number;
  spotsLeft: number;
  /** Why this student cannot register now (null when they can, or already did). */
  blockReason: string | null;
  /** Registering now is a walk-in (during check-in). */
  walkIn: boolean;
  registration: QciV6MyRegistration | null;
  /** Identity prefill, from the CIEL profile. */
  me: {
    name: string;
    email: string;
    studentId: string;
    department: string;
    university: string;
    phone: string;
    verified: boolean;
  };
  isLead: boolean;
  isMarshal: boolean;
  /** Check-in allowed now (registered, inside the window, not yet checked in). */
  canCheckIn: boolean;
  /** Why not ('' when allowed or already checked in). */
  checkInMessage: string;
  canCheckOut: boolean;
  /** An open presence check this student has not answered (2 minutes to tap). */
  presence: { id: string; at: string; expiresAt: string } | null;
  inbox: QciV6InboxItem[];
  /** After the event: the lead's summary. */
  summary: string;
  /** "The public record appears once the partner confirms." etc. */
  publishNote: string;
};

/** Public event page (no sign-in, no personal data). */
export type QciV6PublicEvent = QciV6StageInfo & {
  joinCode: string;
  joinUrl: string;
  title: string;
  activityType: string;
  activityTypeOther: string;
  description: string;
  sdgs: number[];
  eventDate: string;
  startTime: string;
  endTime: string;
  online: boolean;
  location: string;
  timeMode: QciTimeMode;
  university: string;
  audienceLabel: string;
  capacity: number;
  registered: number;
  spotsLeft: number;
  registrationOpen: boolean;
  window: QciV6WindowView;
};

/** The faculty email link. */
export type QciV6ApproveLinkView = {
  /** approve: the event waits for approval; review: the report waits for review; done: nothing to do. */
  step: 'approve' | 'review' | 'done';
  /** What happened last ('' while waiting). */
  outcome: '' | 'approved' | 'returned' | 'withdrawn' | 'reviewed';
  note: string;
  view: QciV6FacultyView;
};

/** An organisation's own page (its link). Totals only: never names, photos or contacts. */
export type QciV6OrgView = QciV6StageInfo & {
  role: 'org';
  org: {
    id: string;
    role: QciOrgRole;
    roleLabel: string;
    name: string;
    contact: string;
    status: QciOrgStatus;
    statusLabel: string;
    how: string;
    note: string;
    answeredBy: string;
  };
  event: Pick<
    QciV6EventFields,
    | 'id'
    | 'title'
    | 'description'
    | 'sdgs'
    | 'eventDate'
    | 'startTime'
    | 'endTime'
    | 'online'
    | 'location'
    | 'timeMode'
    | 'timeModeLabel'
    | 'university'
    | 'leadName'
    | 'facultyName'
    | 'activityType'
    | 'activityTypeOther'
  >;
  window: QciV6WindowView;
  /** Options for "How are you hosting / taking part?" */
  howOptions: string[];
  /** The event has ended (wording changes to "Did you host…"). */
  ended: boolean;
  canConfirm: boolean;
  /** "Ask for a change" is offered only while registration is open (before check-in). */
  canAskChange: boolean;
  canSayNo: boolean;
  /** Totals only, after they confirmed. */
  totals: { registered: number; checkedIn: number } | null;
  /** The headcount step (after faculty review). */
  headcount: {
    /** This organisation is asked now. */
    asked: boolean;
    /** Another organisation gives it ("{org} is confirming the headcount."). */
    byOther: string;
    deadline: string | null;
    value: number | null;
    status: '' | 'confirmed' | 'noreply';
  };
  /** Other organisations still waiting (names), for "published once … confirms". */
  waitingNames: string[];
  /** Group photos, only when the lead made the record public. */
  evidence: Array<{
    view: string;
    name: string;
    type: string;
    caption: string;
  }>;
};

/**
 * A marshal's phone (and the lead's, if wanted): who is registered and who is in, to mark students
 * with no phone present or mark early leavers. No photos, no contact details.
 */
export type QciV6MarshalDesk = QciV6StageInfo & {
  role: 'marshal';
  eventId: string;
  title: string;
  online: boolean;
  timeMode: QciTimeMode;
  window: QciV6WindowView;
  stats: { registered: number; checkedIn: number; onsite: number };
  roster: Array<{
    id: string;
    name: string;
    studentId: string;
    department: string;
    isLead: boolean;
    checkInAt: string | null;
    checkOutAt: string | null;
    inText: string;
    outText: string;
    checkInMode: QciV6CheckInMode;
    checkOutMode: QciV6CheckOutMode;
    markedBy: string;
  }>;
  /** Manual marks this viewer has made, and the cap (15). */
  myMarks: number;
  cap: number;
};

export type QciV6QrView = {
  token: string;
  slot: number;
  secondsLeft: number;
  joinUrl: string;
};

export type QciV6CheckInResult = {
  checkedIn: true;
  mode: QciV6CheckInMode;
  /** Same time: the full minutes now pending. Come and go: 0 (the time is running). */
  minutes: number;
  checks: string[];
  flags: string[];
};

export type QciV6CheckOutResult = {
  minutes: number;
  minutesText: string;
  outGpsOk: boolean | null;
};

/** The QR is checked when the camera reads it; the ticket keeps it good for 3 minutes. */
export type QciV6ScanDto = { scans: string[]; purpose: "in" | "out" };
export type QciV6ScanTicket = { ticket: string; expiresAt: string };
