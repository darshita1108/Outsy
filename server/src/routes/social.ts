import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth, writeRateLimiter } from '../middleware/firewall';
import { env } from '../config/env';
import {
  ConversationModel,
  EventCacheModel,
  EventModel,
  FriendModel,
  MessageModel,
  PlanModel,
  ProfileModel,
  SavedItemModel,
  SearchHistoryModel,
  TrustedContactModel,
} from '../models';
import { serializePublicProfile } from '../lib/serializers';

export const socialRouter = Router();

// --- Saved Items ---
socialRouter.get('/saved', requireAuth, async (req, res, next) => {
  try {
    const items = await SavedItemModel.find({ userId: req.auth!.userId }).sort({ createdAt: -1 }).lean();
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
});

socialRouter.post('/saved/toggle', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      itemType: z.enum(['plan', 'event', 'place', 'person']),
      itemId: z.string().min(1),
      title: z.string().max(160).optional(),
      subtitle: z.string().max(240).optional(),
      imageUrl: z.string().max(600).optional(),
      metadata: z.record(z.unknown()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid saved item payload.' });

    const existing = await SavedItemModel.findOne({
      userId: req.auth!.userId,
      itemType: parsed.data.itemType,
      itemId: parsed.data.itemId,
    });
    if (existing) {
      await SavedItemModel.deleteOne({ _id: existing._id });
      return res.json({ saved: false });
    }
    await SavedItemModel.create({ userId: req.auth!.userId, ...parsed.data });
    return res.json({ saved: true });
  } catch (err) {
    return next(err);
  }
});

// --- Events ---
socialRouter.get('/events', async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const filter: Record<string, unknown> = {
      status: 'upcoming',
      startsAt: { $gte: new Date(Date.now() - 3 * 3600 * 1000) },
    };
    if (city) filter.city = new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const events = await EventModel.find(filter).sort({ startsAt: 1 }).limit(40).lean();
    return res.json({ events });
  } catch (err) {
    return next(err);
  }
});

// --- Live Events (SerpApi Google Events / Ticketmaster Discovery + 12h MongoDB Cache) ---
socialRouter.get('/events/live', async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    if (!city || city.length < 2) {
      return res.status(400).json({ error: 'A valid city name is required.', events: [] });
    }
    const cityKey = city.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const dbEventsRaw = await EventModel.find({
      status: 'upcoming',
      startsAt: { $gte: new Date(Date.now() - 3 * 3600 * 1000) },
      city: new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    })
      .sort({ startsAt: 1 })
      .limit(20)
      .lean();

    const dbMapped = dbEventsRaw.map((e) => ({
      id: String(e._id),
      title: e.title,
      startDateLabel: e.startsAt ? new Date(e.startsAt).toISOString() : '',
      when: e.startsAt ? new Date(e.startsAt).toLocaleString() : '',
      venueName: e.venueName || '',
      address: e.address || e.area || e.city,
      description: e.description || '',
      thumbnail: e.imageUrl || null,
      link: e.bookingUrl || null,
      tickets: e.bookingUrl ? [{ source: 'Booking', link: e.bookingUrl }] : [],
    }));

    if (!env.events.serpApiKey && !env.events.ticketmasterApiKey) {
      return res.json({
        configured: dbMapped.length > 0,
        city,
        fetchedAt: new Date().toISOString(),
        events: dbMapped,
      });
    }

    const cached = await EventCacheModel.findOne({ cityKey }).lean();
    const cacheMaxAgeMs = env.events.cacheHours * 3600_000;
    if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < cacheMaxAgeMs) {
      return res.json({
        configured: true,
        cached: true,
        city,
        fetchedAt: new Date(cached.fetchedAt).toISOString(),
        events: [...dbMapped, ...(cached.events || [])],
      });
    }

    let liveEvents: any[] = [];
    if (env.events.serpApiKey) {
      const url = `https://serpapi.com/search.json?${new URLSearchParams({
        engine: 'google_events',
        q: `Events in ${city}`,
        api_key: env.events.serpApiKey,
      }).toString()}`;
      const r = await fetch(url);
      if (r.ok) {
        const json = (await r.json()) as { events_results?: any[] };
        liveEvents = (json.events_results ?? [])
          .map((e, i) => {
            const title = typeof e?.title === 'string' ? e.title.trim() : '';
            if (!title) return null;
            const addr = Array.isArray(e.address) ? e.address.filter((x: unknown) => typeof x === 'string') : [];
            const tickets = (Array.isArray(e.ticket_info) ? e.ticket_info : [])
              .map((t: any) => ({ source: String(t?.source ?? '').trim(), link: typeof t?.link === 'string' && t.link.startsWith('https://') ? t.link : null }))
              .filter((t: any) => t.source && t.link)
              .slice(0, 4);
            return {
              id: `${i}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`,
              title,
              startDateLabel: String(e.date?.start_date ?? ''),
              when: String(e.date?.when ?? ''),
              venueName: String(e.venue?.name ?? addr[0]?.split(',')[0] ?? ''),
              address: addr.join(', '),
              description: String(e.description ?? '').slice(0, 400),
              thumbnail: typeof e.image === 'string' && e.image.startsWith('https://') ? e.image : typeof e.thumbnail === 'string' && e.thumbnail.startsWith('https://') ? e.thumbnail : null,
              link: typeof e.link === 'string' && e.link.startsWith('https://') ? e.link : null,
              tickets,
            };
          })
          .filter(Boolean);
      }
    } else if (env.events.ticketmasterApiKey) {
      const url = `https://app.ticketmaster.com/discovery/v2/events.json?${new URLSearchParams({
        apikey: env.events.ticketmasterApiKey,
        city,
        sort: 'date,asc',
        size: '25',
      }).toString()}`;
      const r = await fetch(url);
      if (r.ok) {
        const json = (await r.json()) as { _embedded?: { events?: any[] } };
        liveEvents = (json._embedded?.events ?? []).map((e) => {
          const venue = e._embedded?.venues?.[0];
          const img = (e.images ?? []).find((im: any) => im.url?.startsWith('https://'))?.url ?? null;
          return {
            id: String(e.id),
            title: String(e.name || 'Event'),
            startDateLabel: String(e.dates?.start?.localDate ?? ''),
            when: [e.dates?.start?.localDate, e.dates?.start?.localTime].filter(Boolean).join(' '),
            venueName: String(venue?.name ?? ''),
            address: [venue?.address?.line1, venue?.city?.name].filter(Boolean).join(', '),
            description: String(e.info || e.pleaseNote || '').slice(0, 400),
            thumbnail: img,
            link: typeof e.url === 'string' && e.url.startsWith('https://') ? e.url : null,
            tickets: typeof e.url === 'string' && e.url.startsWith('https://') ? [{ source: 'Ticketmaster', link: e.url }] : [],
          };
        });
      }
    }

    const fetchedAt = new Date();
    await EventCacheModel.findOneAndUpdate(
      { cityKey },
      { $set: { city, fetchedAt, events: liveEvents } },
      { upsert: true }
    );

    return res.json({
      configured: true,
      cached: false,
      city,
      fetchedAt: fetchedAt.toISOString(),
      events: [...dbMapped, ...liveEvents],
    });
  } catch (err) {
    return next(err);
  }
});

socialRouter.get('/events/:id', async (req, res, next) => {
  try {
    const event = await EventModel.findById(req.params.id).lean();
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    const plans = await PlanModel.find({ status: 'open', title: { $regex: event.title.slice(0, 20), $options: 'i' } })
      .sort({ startsAt: 1 })
      .limit(10)
      .lean();
    return res.json({ event, plans });
  } catch (err) {
    return next(err);
  }
});

socialRouter.post('/events', requireAuth, requireAdmin, writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      title: z.string().min(2).max(160),
      city: z.string().min(2).max(80),
      venueName: z.string().min(2).max(160),
      area: z.string().max(120).optional(),
      startsAt: z.string(),
      description: z.string().max(2000).optional(),
      bookingUrl: z.string().max(600).optional(),
      priceLabel: z.string().max(60).optional(),
      imageUrl: z.string().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid event payload.' });
    const event = await EventModel.create({
      ...parsed.data,
      startsAt: new Date(parsed.data.startsAt),
      status: 'upcoming',
    });
    return res.status(201).json({ event });
  } catch (err) {
    return next(err);
  }
});

socialRouter.patch('/events/:id', requireAuth, requireAdmin, writeRateLimiter, async (req, res, next) => {
  try {
    const status = req.body?.status;
    if (!['upcoming', 'cancelled', 'expired'].includes(status)) {
      return res.status(400).json({ error: 'Invalid event status.' });
    }
    await EventModel.updateOne({ _id: req.params.id }, { $set: { status } });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// --- Friends ---
socialRouter.get('/friends', requireAuth, async (req, res, next) => {
  try {
    const uid = req.auth!.userId;
    const rows = await FriendModel.find({
      $or: [{ requesterId: uid }, { addresseeId: uid }],
    }).lean();
    const userIds = Array.from(
      new Set(rows.flatMap((r) => [String(r.requesterId), String(r.addresseeId)]))
    );
    const profiles = await ProfileModel.find({ userId: { $in: userIds } }).lean();
    const profileMap = new Map(profiles.map((p) => [String(p.userId), serializePublicProfile(p)]));

    const enriched = rows.map((r) => ({
      id: String(r._id),
      requester_id: String(r.requesterId),
      addressee_id: String(r.addresseeId),
      status: r.status,
      requester: profileMap.get(String(r.requesterId)) ?? null,
      addressee: profileMap.get(String(r.addresseeId)) ?? null,
    }));

    return res.json({
      friends: enriched.filter((r) => r.status === 'accepted'),
      incoming: enriched.filter((r) => r.status === 'pending' && r.addressee_id === uid),
      outgoing: enriched.filter((r) => r.status === 'pending' && r.requester_id === uid),
    });
  } catch (err) {
    return next(err);
  }
});

socialRouter.post('/friends/request', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const addresseeId = String(req.body?.addresseeId || '');
    if (!addresseeId || addresseeId === req.auth!.userId) {
      return res.status(400).json({ error: 'Invalid friend request target.' });
    }
    const existing = await FriendModel.findOne({
      $or: [
        { requesterId: req.auth!.userId, addresseeId },
        { requesterId: addresseeId, addresseeId: req.auth!.userId },
      ],
    });
    if (existing) return res.json({ friend: existing });
    const friend = await FriendModel.create({
      requesterId: req.auth!.userId,
      addresseeId,
      status: 'pending',
    });
    return res.status(201).json({ friend });
  } catch (err) {
    return next(err);
  }
});

socialRouter.post('/friends/:id/respond', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const status = req.body?.status;
    if (!['accepted', 'declined'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    await FriendModel.updateOne(
      { _id: req.params.id, addresseeId: req.auth!.userId },
      { $set: { status } }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

socialRouter.delete('/friends/:id', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    await FriendModel.deleteOne({
      _id: req.params.id,
      $or: [{ requesterId: req.auth!.userId }, { addresseeId: req.auth!.userId }],
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// --- Trusted Contacts ---
socialRouter.get('/trusted-contacts', requireAuth, async (req, res, next) => {
  try {
    const contacts = await TrustedContactModel.find({ userId: req.auth!.userId }).sort({ createdAt: -1 }).lean();
    return res.json({ contacts });
  } catch (err) {
    return next(err);
  }
});

socialRouter.post('/trusted-contacts', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(1).max(80),
      phone: z.string().min(5).max(30),
      email: z.string().email().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid trusted contact.' });
    const contact = await TrustedContactModel.create({
      userId: req.auth!.userId,
      ...parsed.data,
    });
    return res.status(201).json({ contact });
  } catch (err) {
    return next(err);
  }
});

socialRouter.delete('/trusted-contacts/:id', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    await TrustedContactModel.deleteOne({ _id: req.params.id, userId: req.auth!.userId });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// --- Search History ---
socialRouter.get('/search-history', requireAuth, async (req, res, next) => {
  try {
    const rows = await SearchHistoryModel.find({ userId: req.auth!.userId })
      .sort({ createdAt: -1 })
      .limit(12)
      .lean();
    return res.json({ history: rows.map((r) => ({ id: String(r._id), query: r.query, created_at: r.createdAt })) });
  } catch (err) {
    return next(err);
  }
});

socialRouter.post('/search-history', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const query = String(req.body?.query || '').trim();
    if (!query) return res.json({ ok: true });
    await SearchHistoryModel.create({ userId: req.auth!.userId, query: query.slice(0, 120) });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// --- My Conversations ---
socialRouter.get('/conversations', requireAuth, async (req, res, next) => {
  try {
    const convs = await ConversationModel.find({ participantIds: req.auth!.userId })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();
    const planIds = convs.map((c) => c.planId).filter(Boolean);
    const plans = await PlanModel.find({ _id: { $in: planIds } }).lean();
    const planMap = new Map(plans.map((p) => [String(p._id), p]));

    const latestByConv = await Promise.all(
      convs.map(async (c) => {
        const last = await MessageModel.findOne({ conversationId: c._id }).sort({ createdAt: -1 }).lean();
        const plan = c.planId ? planMap.get(String(c.planId)) : null;
        return {
          id: String(c._id),
          plan_id: c.planId ? String(c.planId) : null,
          title: plan?.title ?? 'Chat',
          is_read_only: plan?.status === 'cancelled' || plan?.status === 'completed',
          updated_at: c.updatedAt,
          plan: plan
            ? {
                starts_at: plan.startsAt,
                venue_name: plan.venueName,
                city: plan.city,
                status: plan.status,
                category: { name: plan.categoryName },
              }
            : null,
          latest_message: last
            ? {
                body: last.body,
                message_type: last.kind,
                created_at: last.createdAt,
              }
            : null,
        };
      })
    );
    return res.json({ conversations: latestByConv });
  } catch (err) {
    return next(err);
  }
});
