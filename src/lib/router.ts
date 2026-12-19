export type RoutePage = 'home' | 'compare' | 'comps' | 'compDetail' | 'augments' | 'items' | 'champions';

export interface ParsedRoute {
  page: RoutePage;
  compId: string | null;
  fromPatchId: string | null;
  toPatchId: string | null;
  side: 'from' | 'to' | null;
  viewPatchId: string | null;
}

export const PAGE_PATHS: Record<Exclude<RoutePage, 'compDetail'>, string> = {
  home: '/',
  compare: '/so-sanh',
  comps: '/doi-hinh',
  augments: '/loi-nang-cap',
  items: '/trang-bi',
  champions: '/do-theo-tuong',
};

export function parseLocation(pathname: string, search: string): ParsedRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  const fromPatchId = params.get('from');
  const toPatchId = params.get('to');
  const rawSide = params.get('side');
  const side: 'from' | 'to' | null = rawSide === 'from' ? 'from' : rawSide === 'to' ? 'to' : null;
  const viewPatchId = params.get('viewPatch') || params.get('patch') || null;

  // Legacy ?view=tong-hop and ?view=danh-sach all land on the unified /doi-hinh list
  if (cleanPath === '/' || cleanPath === '') {
    return { page: 'home', compId: null, fromPatchId, toPatchId, side, viewPatchId };
  }
  if (cleanPath === '/so-sanh') {
    return { page: 'compare', compId: null, fromPatchId, toPatchId, side, viewPatchId };
  }
  if (cleanPath === '/doi-hinh') {
    return { page: 'comps', compId: null, fromPatchId, toPatchId, side, viewPatchId };
  }
  if (cleanPath.startsWith('/doi-hinh/')) {
    const rawId = cleanPath.slice('/doi-hinh/'.length);
    try {
      return { page: 'compDetail', compId: decodeURIComponent(rawId), fromPatchId, toPatchId, side, viewPatchId };
    } catch {
      return { page: 'compDetail', compId: rawId, fromPatchId, toPatchId, side, viewPatchId };
    }
  }
  if (cleanPath === '/loi-nang-cap') {
    return { page: 'augments', compId: null, fromPatchId, toPatchId, side, viewPatchId };
  }
  if (cleanPath === '/trang-bi') {
    return { page: 'items', compId: null, fromPatchId, toPatchId, side, viewPatchId };
  }
  if (cleanPath === '/do-theo-tuong') {
    return { page: 'champions', compId: null, fromPatchId, toPatchId, side, viewPatchId };
  }
  return { page: 'home', compId: null, fromPatchId, toPatchId, side, viewPatchId };
}

export function buildHref(
  page: RoutePage,
  options?: {
    compId?: string | null;
    fromPatchId?: string;
    toPatchId?: string;
    side?: 'from' | 'to' | null;
    defaultFrom?: string;
    defaultTo?: string;
  },
): string {
  const base =
    page === 'compDetail' && options?.compId
      ? `/doi-hinh/${encodeURIComponent(options.compId)}`
      : page === 'compDetail'
        ? '/doi-hinh'
        : PAGE_PATHS[page];

  const params = new URLSearchParams();
  if (options?.fromPatchId && options.fromPatchId !== options.defaultFrom) {
    params.set('from', options.fromPatchId);
  }
  if (options?.toPatchId && options.toPatchId !== options.defaultTo) {
    params.set('to', options.toPatchId);
  }
  if ((page === 'comps' || page === 'compDetail') && options?.side === 'from') {
    params.set('side', 'from');
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function isPlainLeftClick(e: React.MouseEvent<HTMLAnchorElement>): boolean {
  return (
    !e.defaultPrevented &&
    e.button === 0 &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey
  );
}
