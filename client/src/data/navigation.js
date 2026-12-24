import {
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardCheck,
  Image,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Shield,
  Users,
} from 'lucide-react';

export const navigationGroups = [
  {
    label: 'CLASSROOM',
    items: [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, slug: 'dashboard' },
      { label: 'Announcements', to: '/announcements', icon: Megaphone, slug: 'announcements' },
      { label: 'Study hub', to: '/study-hub', icon: BookOpen, slug: 'study-hub' },
      { label: 'Assignments', to: '/assignments', icon: ClipboardCheck, slug: 'assignments' },
      { label: 'Discussions', to: '/discussions', icon: MessageCircle, slug: 'discussions' },
    ],
  },
  {
    label: 'COMMUNITY',
    items: [
      { label: 'Class gallery', to: '/gallery', icon: Image, slug: 'gallery' },
      { label: 'Classmates', to: '/classmates', icon: Users, slug: 'classmates' },
      { label: 'Events & polls', to: '/events', icon: CalendarDays, slug: 'events' },
    ],
  },
  {
    label: 'GROWTH',
    items: [
      { label: 'Placement hub', to: '/placement', icon: BriefcaseBusiness, slug: 'placement' },
      { label: 'Admin panel', to: '/admin', icon: Shield, slug: 'admin' },
    ],
  },
];

export const moduleBySlug = Object.fromEntries(
  navigationGroups.flatMap((group) => group.items
    .filter((item) => item.slug)
    .map((item) => [item.slug, { title: item.label }])),
);
