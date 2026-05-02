'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import type { LoginType } from '@/contexts/AuthContext';

const nav: Record<LoginType, { label: string; href: string }[]> = {
  student: [
    { label: 'Dashboard', href: '/dashboard/student' },
    { label: 'Available Quizzes', href: '/dashboard/student/quizzes' },
    { label: 'Attempt History', href: '/dashboard/student/history' },
    { label: 'Profile', href: '/dashboard/student/profile' },
  ],
  faculty: [
    { label: 'Dashboard', href: '/dashboard/faculty' },
    { label: 'Subjects', href: '/dashboard/faculty/subjects' },
    { label: 'Question Bank', href: '/dashboard/faculty/questions' },
    { label: 'Quizzes', href: '/dashboard/faculty/quizzes' },
    { label: 'Students', href: '/dashboard/faculty/students' },
    { label: 'Profile', href: '/dashboard/faculty/profile' },
  ],
  admin: [
    { label: 'Overview', href: '/dashboard/admin' },
    { label: 'Verify Users', href: '/dashboard/admin/verify' },
    { label: 'Verified Users', href: '/dashboard/admin/verified' },
    { label: 'Deleted Users', href: '/dashboard/admin/deleted' },
    { label: 'Profile', href: '/dashboard/admin/profile' },
  ],
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    const role = pathname?.split('/')[2] as LoginType | undefined;
    if (role && role !== user.loginType) router.replace(`/dashboard/${user.loginType}`);
  }, [user, loading, router, pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="animate-pulse text-navy">Loading...</div>
      </div>
    );
  }

  const links = nav[user.loginType];
  const isAttemptPage = pathname?.includes('/dashboard/student/attempt/');

  if (isAttemptPage) {
    return <div className="min-h-screen bg-surface">{children}</div>;
  }

  return (
    <div className="min-h-screen flex bg-surface">
      <aside className="w-56 bg-navy-dark text-white flex flex-col fixed h-full">
        <div className="p-4 border-b border-white/10">
          <Link href="/" className="font-bold text-lg text-primary-light">JUET Quiz</Link>
          <p className="text-xs text-gray-400 mt-1 capitalize">{user.loginType}</p>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`block px-3 py-2 rounded-lg text-sm transition ${pathname === item.href ? 'bg-primary text-white' : 'text-gray-300 hover:bg-white/10'}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-white/10">
          <button
            onClick={async () => {
              try {
                await logout();
              } catch {
                // Backend may be down; still clear local state and go to login
              }
              router.push('/login');
            }}
            className="w-full text-left px-3 py-2 rounded-lg text-sm text-gray-400 hover:bg-white/10 hover:text-white"
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 ml-56 p-6">{children}</main>
    </div>
  );
}
