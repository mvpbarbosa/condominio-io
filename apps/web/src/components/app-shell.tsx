'use client';

import {
  Bell,
  Blocks,
  Briefcase,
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
  Tags,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ComponentType, Fragment, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form';
import { LoadingState, RetryAlert } from '@/components/ui/surface';
import { errorMessage, sessionRequest } from '@/lib/api/client';
import { useUnreadCount } from '@/lib/api/community';
import { CondominiumProvider, useCondominium, useMe } from '@/lib/condominium-context';
import { firstName } from '@/lib/format';
import { cn } from '@/lib/utils';

type NavGroup = 'main' | 'admin' | 'platform';

export interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  group: NavGroup;
  // Permissão no condomínio do contexto que mostra o item; sem ela, o item é de todo membro.
  permission?: string;
  // Permissão de papel global, para os itens da plataforma.
  platformPermission?: string;
  // Tela que só existe dentro de um condomínio: some para quem não tem vínculo com nenhum.
  needsCondominium?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/painel', label: 'Painel', icon: LayoutDashboard, group: 'main' },
  {
    href: '/reservas',
    label: 'Reservas',
    icon: CalendarDays,
    group: 'main',
    permission: 'reservation.read',
  },
  {
    href: '/comunicados',
    label: 'Comunicados',
    icon: Megaphone,
    group: 'main',
    needsCondominium: true,
  },
  { href: '/notificacoes', label: 'Notificações', icon: Bell, group: 'main' },
  { href: '/veiculos', label: 'Veículos', icon: Car, group: 'main', permission: 'vehicle.read' },
  {
    href: '/pedidos',
    label: 'Pedidos',
    icon: ClipboardList,
    group: 'main',
    needsCondominium: true,
  },
  { href: '/conta', label: 'Minha conta', icon: UserRound, group: 'main' },
  {
    href: '/estrutura',
    label: 'Estrutura',
    icon: Blocks,
    group: 'admin',
    permission: 'condominium.manage',
  },
  {
    href: '/moradores',
    label: 'Moradores',
    icon: Contact,
    group: 'admin',
    permission: 'resident.create',
  },
  {
    href: '/espacos',
    label: 'Espaços',
    icon: LandPlot,
    group: 'admin',
    permission: 'space.update',
  },
  {
    href: '/convites',
    label: 'Convites',
    icon: UserPlus,
    group: 'admin',
    permission: 'identity.invite',
  },
  { href: '/membros', label: 'Membros', icon: Users, group: 'admin', permission: 'role.manage' },
  {
    href: '/papeis',
    label: 'Papéis',
    icon: ShieldCheck,
    group: 'admin',
    permission: 'role.manage',
  },
  {
    href: '/auditoria',
    label: 'Auditoria',
    icon: History,
    group: 'admin',
    permission: 'audit.read',
  },
  {
    href: '/plataforma/clientes',
    label: 'Clientes',
    icon: Briefcase,
    group: 'platform',
    platformPermission: 'platform.tenant.manage',
  },
  {
    href: '/plataforma/planos',
    label: 'Planos',
    icon: Tags,
    group: 'platform',
    platformPermission: 'platform.plan.manage',
  },
];

const GROUP_TITLES: Record<Exclude<NavGroup, 'main'>, string> = {
  admin: 'Administração',
  platform: 'Plataforma',
};

export function visibleNavItems(
  items: NavItem[],
  access: {
    can: (permission: string) => boolean;
    canOnPlatform: (permission: string) => boolean;
    hasCondominium: boolean;
  },
): NavItem[] {
  return items.filter(
    (item) =>
      (!item.permission || access.can(item.permission)) &&
      (!item.platformPermission || access.canOnPlatform(item.platformPermission)) &&
      (!item.needsCondominium || access.hasCondominium),
  );
}

function NavLink({ item, pathname, count }: { item: NavItem; pathname: string; count?: number }) {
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
      {count ? (
        <span className="ml-auto min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-semibold leading-5 text-primary-foreground">
          <span aria-hidden>{count > 99 ? '99+' : count}</span>
          <span className="sr-only">, {count} não lida(s)</span>
        </span>
      ) : null}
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
  const { can, canOnPlatform, membership } = useCondominium();
  const { data: unread = 0 } = useUnreadCount();
  const items = visibleNavItems(NAV_ITEMS, {
    can,
    canOnPlatform,
    hasCondominium: Boolean(membership),
  });
  const groups = (['admin', 'platform'] as const).filter((group) =>
    items.some((item) => item.group === group),
  );
  // No celular o menu é uma faixa que rola para o lado; o degradê na borda mostra que há mais itens.
  return (
    <div className="relative">
      <nav aria-label="Principal" className="flex gap-1 overflow-x-auto pr-8 md:flex-col md:pr-0">
        {items
          .filter((item) => item.group === 'main')
          .map((item) => (
            <NavLink
              key={item.href}
              item={item}
              pathname={pathname}
              count={item.href === '/notificacoes' ? unread : undefined}
            />
          ))}
        {groups.map((group) => (
          <Fragment key={group}>
            <p className="hidden px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:block">
              {GROUP_TITLES[group]}
            </p>
            {items
              .filter((item) => item.group === group)
              .map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} />
              ))}
          </Fragment>
        ))}
      </nav>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-background md:hidden"
      />
    </div>
  );
}

function TopBar() {
  const router = useRouter();
  const { me, memberships, membership, selectCondominium } = useCondominium();

  const [leaving, setLeaving] = useState(false);

  const logout = async () => {
    setLeaving(true);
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
          <Link
            href="/conta"
            title="Minha conta"
            className="hidden text-sm font-medium hover:text-primary hover:underline sm:inline"
          >
            {firstName(me.person.fullName)}
          </Link>
          <Button variant="ghost" size="sm" loading={leaving} onClick={() => void logout()}>
            {leaving ? null : <LogOut aria-hidden className="h-4 w-4" />}
            Sair
          </Button>
        </div>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me, isPending, error, refetch } = useMe();

  if (isPending) {
    return (
      <div className="p-8">
        <LoadingState />
      </div>
    );
  }
  if (error || !me) {
    return (
      <div className="mx-auto max-w-md p-8">
        <RetryAlert
          message={errorMessage(error, 'Não foi possível carregar seus dados.')}
          onRetry={() => void refetch()}
        />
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
