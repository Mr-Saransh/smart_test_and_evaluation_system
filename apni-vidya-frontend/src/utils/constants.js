/* ═══════════════════════════════════════════════
   CONSTANTS — Roles, Nav Items, Status Maps, Colors
   ═══════════════════════════════════════════════ */

import {
  HomeIcon, BuildingIcon, UsersIcon, UserCheckIcon, BookOpenIcon,
  CalendarIcon, FileTextIcon, CurrencyIcon, ClipboardIcon, SettingsIcon,
  MegaphoneIcon, BellIcon, AwardIcon, ClockIcon, TrendingUpIcon, ShieldIcon, CpuIcon, VideoIcon
} from '../components/common/Icons';

/* ─── Roles ─── */
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  INSTITUTE_ADMIN: 'institute_admin',
  TEACHER: 'teacher',
  STUDENT: 'student',
  PARENT: 'parent',
};

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'Super Admin',
  [ROLES.INSTITUTE_ADMIN]: 'Institute Admin',
  [ROLES.TEACHER]: 'Teacher',
  [ROLES.STUDENT]: 'Student',
  [ROLES.PARENT]: 'Parent',
};

/* ─── Route Prefixes ─── */
export const ROLE_HOME = {
  [ROLES.SUPER_ADMIN]: '/superadmin',
  [ROLES.INSTITUTE_ADMIN]: '/admin',
  [ROLES.TEACHER]: '/teacher',
  [ROLES.STUDENT]: '/student',
  [ROLES.PARENT]: '/parent',
};

/* ─── Sidebar Navigation Per Role ─── */
/* Admin uses grouped navigation; other roles use flat arrays.
   Use flatNavItems(role) to get a flat array for any role. */
export const NAV_ITEMS = {
  [ROLES.SUPER_ADMIN]: [
    { id: 'overview', label: 'User Monitor', path: '/superadmin', icon: UsersIcon },
    { id: 'institutes', label: 'Institutes', path: '/superadmin/institutes', icon: BuildingIcon },
  ],

  [ROLES.INSTITUTE_ADMIN]: [
    { group: null, items: [
      { id: 'overview', label: 'Dashboard', path: '/admin', icon: HomeIcon },
    ]},
    { group: 'People', items: [
      { id: 'students', label: 'Students', path: '/admin/students', icon: UsersIcon },
      { id: 'teachers', label: 'Teachers', path: '/admin/teachers', icon: UserCheckIcon },
      { id: 'enrollments', label: 'Enrollments', path: '/admin/enrollments', icon: UserCheckIcon },
    ]},
    { group: 'Examinations', items: [
      { id: 'batches', label: 'Batches', path: '/admin/batches', icon: BuildingIcon },
      { id: 'tests', label: 'Tests', path: '/admin/tests', icon: FileTextIcon },
    ]},
    { group: 'Finance', items: [
      { id: 'billing', label: 'Billing & Plan', path: '/admin/billing', icon: CurrencyIcon },
    ]},
    { group: 'Communication', items: [
      { id: 'announcements', label: 'Announcements', path: '/admin/announcements', icon: MegaphoneIcon },
      { id: 'notifications', label: 'Notifications', path: '/admin/notifications', icon: BellIcon },
      { id: 'reports', label: 'Reports', path: '/admin/reports', icon: TrendingUpIcon },
      { id: 'leaderboard', label: 'Leaderboard', path: '/leaderboard', icon: AwardIcon },
    ]},
    { group: 'Settings', items: [
      { id: 'institute', label: 'Institute', path: '/admin/institute', icon: BuildingIcon },
      { id: 'settings', label: 'Settings', path: '/admin/settings', icon: SettingsIcon },
    ]},
  ],

  [ROLES.TEACHER]: [
    { id: 'home', label: 'Dashboard', path: '/teacher', icon: HomeIcon },
    { id: 'tests', label: 'Tests', path: '/teacher/tests', icon: FileTextIcon },
    { id: 'students', label: 'Students', path: '/teacher/students', icon: UsersIcon },
    { id: 'announcements', label: 'Announcements', path: '/teacher/announcements', icon: MegaphoneIcon },
    { id: 'leaderboard', label: 'Leaderboard', path: '/leaderboard', icon: AwardIcon },
    { id: 'settings', label: 'Settings', path: '/teacher/settings', icon: SettingsIcon },
  ],

  [ROLES.STUDENT]: [
    { id: 'home', label: 'Dashboard', path: '/student', icon: HomeIcon },
    { id: 'tests', label: 'Tests', path: '/student/tests', icon: FileTextIcon },
    { id: 'progress', label: 'Progress', path: '/student/progress', icon: TrendingUpIcon },
    { id: 'announcements', label: 'Announcements', path: '/student/announcements', icon: MegaphoneIcon },
    { id: 'leaderboard', label: 'Leaderboard', path: '/student/leaderboard', icon: AwardIcon },
    { id: 'profile', label: 'My Profile', path: '/student/profile', icon: UsersIcon },
    { id: 'settings', label: 'Settings', path: '/student/settings', icon: SettingsIcon },
  ],

  [ROLES.PARENT]: [
    { id: 'home', label: 'Dashboard', path: '/parent', icon: HomeIcon },
    { id: 'leaderboard', label: 'Rankings', path: '/parent/leaderboard', icon: AwardIcon },
    { id: 'progress', label: 'Progress', path: '/parent/progress', icon: TrendingUpIcon },
    { id: 'announcements', label: 'Announcements', path: '/parent/announcements', icon: MegaphoneIcon },
    { id: 'settings', label: 'Settings', path: '/parent/settings', icon: SettingsIcon },
  ],
};

/* ─── Mobile Bottom Nav (max 5 items per role) ─── */
export const MOBILE_NAV = {
  [ROLES.SUPER_ADMIN]: ['overview','institutes'],
  [ROLES.INSTITUTE_ADMIN]: ['overview','students','batches','tests','reports'],
  [ROLES.TEACHER]: ['home','tests','students','leaderboard'],
  [ROLES.STUDENT]: ['home','tests','progress','leaderboard'],
  [ROLES.PARENT]: ['home','progress','announcements','settings'],
};

/**
 * Flatten a possibly-grouped NAV_ITEMS array into a simple flat array of items.
 * Works for both grouped (admin) and flat (other roles) structures.
 */
export function flatNavItems(role) {
  const items = NAV_ITEMS[role] || [];
  // If the first element has an `items` key, it's grouped
  if (items.length > 0 && items[0].items) {
    return items.flatMap(g => g.items);
  }
  return items;
}

/* ─── Status Colors & Labels ─── */
export const STATUS_CONFIG = {
  pending: { label: 'Pending', bg: '#FEF3C7', fg: '#D97706' },
  approved: { label: 'Approved', bg: '#D1FAE5', fg: '#059669' },
  rejected: { label: 'Rejected', bg: '#FEE2E2', fg: '#DC2626' },
  active: { label: 'Active', bg: '#D1FAE5', fg: '#059669' },
  draft: { label: 'Draft', bg: '#F3F4F6', fg: '#6B7280' },
  completed: { label: 'Completed', bg: '#DBEAFE', fg: '#2563EB' },
  late: { label: 'Late', bg: '#FEF3C7', fg: '#D97706' },
};

/* ─── Color Palette ─── */
export const COLORS = {
  primary: '#4f46e5',
  primaryHover: '#4338ca',
  primaryLight: '#e0e7ff',
  success: '#10b981',
  successLight: '#d1fae5',
  error: '#ef4444',
  errorLight: '#fee2e2',
  warning: '#f59e0b',
  warningLight: '#fef3c7',
  info: '#3b82f6',
  infoLight: '#dbeafe',
  purple: '#7c3aed',
  purpleLight: '#f5f3ff',
};

/* ─── Question Types ─── */
export const QUESTION_TYPES = [
  { value: 'mcq', label: 'Multiple Choice' },
  { value: 'subjective', label: 'Subjective' },
];

export const DIFFICULTY_LEVELS = [
  { value: 'easy', label: 'Easy', color: '#10b981' },
  { value: 'medium', label: 'Medium', color: '#f59e0b' },
  { value: 'hard', label: 'Hard', color: '#ef4444' },
];
