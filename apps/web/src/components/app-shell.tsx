'use client';

import {
  Bell,
  Blocks,
  Building2,
  CalendarDays,
  Car,
  ClipboardList,
  Contact,
  History,
  LandPlot,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ComponentType, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form';
import { Alert } from '@/components/ui/surface';
import { sessionRequest } from '@/lib/api/client';
import { useUnreadCount } from '@/lib/api/community';
import { CondominiumProvider, useCondominium, useMe } from '@/lib/condominium-context';
import { firstName } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  // Permissão no condomínio do contexto que mostra o item; sem ela, o item é de todo membro.
  permission?: string;
  admin?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/painel', label: 'Painel', icon: LayoutDashboard },
  { href: '/reservas', label: 'Reservas', icon: CalendarDays, permission: 'reservation.read' },
  { href: '/comunicados', label: 'Comunicados', icon: Megaphone },
  { href: '/notificacoes', label: 'Notificações', icon: Bell },
  { href: '/veiculos', label: 'Veículos', icon: Car, permission: 'vehicle.read' },
  { href: '/pedidos', label: 'Pedidos', icon: ClipboardList },
  {
    href: '/estrutura',
    label: 'Estrutura',
    icon: Blocks,
    permission: 'condominium.manage',
    admin: true,
  },
  {
    href: '/moradores',
    label: 'Moradores',
    icon: Contact,
    permission: 'resident.create',
    admin: true,
  },
  { href: '/espacos', label: 'Espaços', icon: LandPlot, permission: 'space.update', admin: true },
  {
    href: '/convites',
    label: 'Convites',
    icon: UserPlus,
    permission: 'identity.invite',
    admin: true,
  },
  { href: '/membros', label: 'Membros', icon: Users, permission: 'role.manage', admin: true },
  { href: '/papeis', label: 'Papéis', icon: ShieldCheck, permission: 'role.manage', admin: true },
  { href: '/auditoria', label: 'Auditoria', icon: History, permission: 'audit.read', admin: true },
];

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const { href, label, icon: Icon } = item;
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium',
        active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted',
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </Link>
  );
}

function UnreadBell() {
  const { data: unread = 0 } = useUnreadCount();
  const label = unread > 0 ? `${unread} notificação(ões) não lida(s)` : 'Sem notificações novas';
  return (
    <Link
      href="/notificacoes"
      aria-label={label}
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted"
    >
      <Bell aria-hidden className="h-4 w-4" />
      {unread > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-4 text-primary-foreground">
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </Link>
  );
}

function Navigation() {
  const pathname = usePathname();
  const { can } = useCondominium();
  const items = NAV_ITEMS.filter((item) => !item.permission || can(item.permission));
  const admin = items.filter((item) => item.admin);
  return (
    <nav aria-label="Principal" className="flex gap-1 overflow-x-auto md:flex-col">
      {items
        .filter((item) => !item.admin)
        .map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}
      {admin.length > 0 ? (
        <p className="hidden px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:block">
          Administração
        </p>
      ) : null}
      {admin.map((item) => (
        <NavLink key={item.href} item={item} pathname={pathname} />
      ))}
    </nav>
  );
}

function TopBar() {
  const router = useRouter();
  const { me, memberships, membership, selectCondominium } = useCondominium();

  const logout = async () => {
    await sessionRequest('/api/session', 'DELETE').catch(() => undefined);
    router.replace('/login');
    router.refresh();
  };

  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex items-center gap-2 font-semibold">
          <Building2 aria-hidden className="h-5 w-5 text-primary" />
          Condomín.io
        </span>
        <div className="ml-auto flex items-center gap-3">
          {memberships.length > 1 ? (
            <Select
              aria-label="Condomínio"
              className="w-56"
              value={membership?.condominiumId}
              onChange={(event) => selectCondominium(event.target.value)}
            >
              {memberships.map((item) => (
                <option key={item.condominiumId} value={item.condominiumId}>
                  {item.condominiumName}
                </option>
              ))}
            </Select>
          ) : membership ? (
            <span className="text-sm text-muted-foreground">{membership.condominiumName}</span>
          ) : null}
          <UnreadBell />
          <span className="hidden text-sm font-medium sm:inline">
            {firstName(me.person.fullName)}
          </span>
          <Button variant="ghost" size="sm" onClick={() => void logout()}>
            <LogOut aria-hidden className="h-4 w-4" />
            Sair
          </Button>
        </div>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me, isPending, error } = useMe();

  if (isPending) {
    return <p className="p-8 text-center text-sm text-muted-foreground">Carregando...</p>;
  }
  if (error || !me) {
    return (
      <div className="mx-auto max-w-md p-8">
        <Alert tone="error">Não foi possível carregar seus dados. Atualize a página.</Alert>
      </div>
    );
  }

  return (
    <CondominiumProvider me={me}>
      <TopBar />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="md:w-52 md:shrink-0">
          <Navigation />
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </CondominiumProvider>
  );
}
