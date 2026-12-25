-- =====================================================================
-- CTUMP - Pháp luật Đại cương (Self-Study, Games & 400-Student Exam LMS)
-- Schema PostgreSQL / Supabase (Production Ready)
-- =====================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  dob TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('student', 'lecturer')),
  password_hash TEXT NOT NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS classrooms (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026 - 2027',
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  chapter TEXT NOT NULL DEFAULT 'Chương 1',
  description TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL CHECK (type IN ('youtube', 'pptx')),
  youtube_url TEXT,
  youtube_id TEXT,
  pptx_file_name TEXT,
  pptx_file_data TEXT,
  slides JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_seconds INTEGER NOT NULL DEFAULT 300,
  attendance_points NUMERIC(6,2) NOT NULL DEFAULT 10,
  penalty_points NUMERIC(6,2) NOT NULL DEFAULT 2,
  default_timeout_seconds INTEGER NOT NULL DEFAULT 8,
  target_class TEXT NOT NULL DEFAULT 'all',
  available_from TIMESTAMPTZ,
  available_until TIMESTAMPTZ,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL DEFAULT 1,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_option_index INTEGER NOT NULL DEFAULT 0,
  explanation TEXT DEFAULT '',
  trigger_time_seconds INTEGER,
  time_limit_seconds INTEGER NOT NULL DEFAULT 8,
  points NUMERIC(6,2) NOT NULL DEFAULT 2,
  penalty_points NUMERIC(6,2) NOT NULL DEFAULT 2
);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_option_index INTEGER,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN ('answered_correct', 'answered_wrong', 'timed_out', 'skipped')),
  score_delta NUMERIC(6,2) NOT NULL DEFAULT 0,
  response_time_ms INTEGER NOT NULL DEFAULT 0,
  answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, question_id)
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  watched_seconds INTEGER NOT NULL DEFAULT 0,
  viewed_slides JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_content BOOLEAN NOT NULL DEFAULT FALSE,
  completed_quiz BOOLEAN NOT NULL DEFAULT FALSE,
  attendance_score NUMERIC(6,2) NOT NULL DEFAULT 0,
  max_score NUMERIC(6,2) NOT NULL DEFAULT 10,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  missed_count INTEGER NOT NULL DEFAULT 0,
  total_penalty NUMERIC(6,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS student_qna (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_email TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  lesson_title TEXT,
  subject TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'answered')),
  answer TEXT,
  answered_by TEXT,
  answered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS classroom_games (
  id TEXT PRIMARY KEY,
  pin_code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL CHECK (mode IN ('lucky_wheel', 'live_quiz', 'true_false_blitz')),
  target_class TEXT NOT NULL DEFAULT 'all',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'finished')),
  bonus_points NUMERIC(6,2) NOT NULL DEFAULT 1,
  time_per_question_seconds INTEGER NOT NULL DEFAULT 15,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  picked_student_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_submissions (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES classroom_games(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_code TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  score NUMERIC(8,2) NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  bonus_points_awarded NUMERIC(6,2) NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'self_play' CHECK (source IN ('self_play', 'lecturer_award')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_id, student_id)
);

CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  max_score NUMERIC(6,2) NOT NULL DEFAULT 10,
  max_attempts INTEGER NOT NULL DEFAULT 1,
  scoring_policy TEXT NOT NULL DEFAULT 'highest',
  shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
  shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
  away_warning_seconds INTEGER NOT NULL DEFAULT 60,
  max_away_warnings INTEGER NOT NULL DEFAULT 3,
  auto_submit_on_max_warnings BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'closed')),
  target_class TEXT NOT NULL DEFAULT 'all',
  access_code TEXT NOT NULL DEFAULT '',
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_submissions (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_code TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  student_email TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'force_submitted')),
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  score NUMERIC(6,2) NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  leave_count INTEGER NOT NULL DEFAULT 0,
  total_away_seconds INTEGER NOT NULL DEFAULT 0,
  max_single_away_seconds INTEGER NOT NULL DEFAULT 0,
  warning_60s_triggered BOOLEAN NOT NULL DEFAULT FALSE,
  warning_count INTEGER NOT NULL DEFAULT 0,
  violations JSONB NOT NULL DEFAULT '[]'::jsonb,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  attempt_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  room TEXT NOT NULL DEFAULT 'all',
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  sender_code TEXT NOT NULL DEFAULT '',
  sender_class TEXT NOT NULL DEFAULT '',
  sender_role TEXT NOT NULL CHECK (sender_role IN ('student', 'lecturer')),
  content TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  google_sheet_webhook_url TEXT NOT NULL DEFAULT '',
  google_sheet_auto_sync BOOLEAN NOT NULL DEFAULT FALSE,
  last_sheet_sync_at TIMESTAMPTZ,
  course_name TEXT NOT NULL DEFAULT 'Pháp luật Đại cương',
  academic_year TEXT NOT NULL DEFAULT '2026 - 2027',
  semester TEXT NOT NULL DEFAULT 'Học kỳ 1',
  default_penalty_points NUMERIC(6,2) NOT NULL DEFAULT 2,
  default_question_time_seconds INTEGER NOT NULL DEFAULT 8
);

CREATE INDEX IF NOT EXISTS idx_attempts_student ON attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_progress_student ON lesson_progress(student_id);
CREATE INDEX IF NOT EXISTS idx_qna_student ON student_qna(student_id);
CREATE INDEX IF NOT EXISTS idx_questions_lesson ON questions(lesson_id);
CREATE INDEX IF NOT EXISTS idx_game_sub_game ON game_submissions(game_id);
CREATE INDEX IF NOT EXISTS idx_game_sub_student ON game_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_exam_sub_exam ON exam_submissions(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_sub_student ON exam_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_exam_sub_warning ON exam_submissions(exam_id, warning_60s_triggered);
CREATE INDEX IF NOT EXISTS idx_chat_room_time ON chat_messages(room, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users(last_seen_at);
