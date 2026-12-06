import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  CloudSun, CalendarDays, FlaskConical, Bug, FileUp, GraduationCap,
  LogOut, LayoutDashboard, UserCircle, Menu, X,
} from 'lucide-react';
import { Logo } from './ui';
import { useAuth } from '@/context/AuthContext';

const LINKS = [
  { to: '/', label: 'Home' },
  { to: '/weather', label: 'Weather, Soil & Climate' },
  { to: '/season-crop', label: 'Season Crop' },
  { to: '/fertilizer', label: 'Fertilizer Guide' },
  { to: '/disease', label: 'Crop Disease' },
  { to: '/report', label: 'Report a Problem' },
  { to: '/experts', label: 'Expert Solutions' },
];

const ICONS = [null, CloudSun, CalendarDays, FlaskConical, Bug, FileUp, GraduationCap];

export default function Header() {
  const { profile, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive ? 'bg-primary-50 text-primary-900' : 'text-ink/80 hover:text-primary-900 hover:bg-primary-50/60'
    }`;

  return (
    <header className={`sticky top-0 z-40 border-b transition-all duration-300 ${
      scrolled ? 'bg-white/95 backdrop-blur shadow-sm border-gray-100' : 'bg-white border-transparent'
    }`}>
      <div className="container-page">
        <div className="flex items-center justify-between h-16 lg:h-[72px]">
          <Logo />

          <nav className="hidden xl:flex items-center gap-1" aria-label="Main navigation">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className={navClass} end={l.to === '/'}>
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {profile ? (
              <>
                <Link to={profile.role === 'expert' ? '/expert-dashboard' : '/dashboard'} className="btn-outline !px-4 !py-2 text-xs">
                  <LayoutDashboard className="w-4 h-4" /> Dashboard
                </Link>
                <span className="flex items-center gap-2 text-sm font-medium text-ink">
                  <UserCircle className="w-5 h-5 text-primary-700" />
                  <span className="max-w-[120px] truncate">{profile.full_name || 'User'}</span>
                </span>
                <button onClick={signOut} className="btn-ghost !bg-primary-900 !text-white !px-4 !py-2 text-xs hover:!bg-primary-800">
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-outline !px-4 !py-2 text-xs">Login</Link>
                <Link to="/register" className="btn-primary !px-4 !py-2 text-xs">Register</Link>
              </>
            )}
          </div>

          <button
            className="md:hidden p-2 rounded-lg text-ink hover:bg-primary-50"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-gray-100 bg-white shadow-lg">
          <nav className="container-page py-4 flex flex-col gap-1" aria-label="Mobile navigation">
            {LINKS.map((l, i) => {
              const Icon = ICONS[i];
              return (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                      isActive ? 'bg-primary-50 text-primary-900' : 'text-ink/80'
                    }`
                  }
                >
                  {Icon && <Icon className="w-5 h-5 text-primary-600" />}
                  {l.label}
                </NavLink>
              );
            })}
            <div className="mt-3 pt-3 border-t border-gray-100 flex flex-col gap-2">
              {profile ? (
                <>
                  <span className="px-3 text-sm font-medium text-ink">Hello, {profile.full_name || 'User'}</span>
                  <Link to={profile.role === 'expert' ? '/expert-dashboard' : '/dashboard'} className="btn-outline">
                    <LayoutDashboard className="w-4 h-4" /> Dashboard
                  </Link>
                  <button onClick={signOut} className="btn-primary">
                    <LogOut className="w-4 h-4" /> Logout
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn-outline">Login</Link>
                  <Link to="/register" className="btn-primary">Register</Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
