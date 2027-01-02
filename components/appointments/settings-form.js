// Translate the account controls at one boundary. Stored values never depend
// on display labels, initials or a team member's (possibly duplicate) name.
const platform = { teams: "Microsoft Teams", meet: "Google Meet", zoom: "Zoom", manual: "Manual links" };
const trigger = {
  creation: "On sale creation",
  handover: "On handover",
  manual: "Manual",
  introduction: "After introduction",
};
const share = { private: "Private", status: "Status only", date: "Status and date" };
const values = (entries, text) => Object.keys(entries).find((key) => entries[key] === text);

export function formValues(data) {
  const p = data.policy;
  const policy = {
    firstSetup: !data.policyVersion,
    on: p.enabled,
    platform: platform[p.platform],
    length: p.durationMin + " min",
    personalDuration: p.allowPersonalDuration,
  };
  if (data.section === "appointments")
    return {
      ...policy,
      showIntro: p.showIntroduction,
      when: trigger[p.trigger],
      who: p.recipients[0].toUpperCase() + p.recipients.slice(1),
      host: p.hostUserId ?? "assigned",
      portal: p.portal,
      share: share[p.otherParty],
      hostOverride: p.allowOverride.host,
      durationOverride: p.allowOverride.duration,
      platformOverride: p.allowOverride.platform,
      chase: !!p.followUp,
      gap: p.followUp?.days === 1 ? "1 day" : (p.followUp?.days ?? 3) + " days",
      max: String(p.followUp?.count ?? 2),
    };
  const s = data.personal;
  return {
    ...policy,
    duration: p.allowPersonalDuration ? s.personalDuration : null,
    pre: s.beforeMin,
    post: s.afterMin,
    limit: s.dailyLimit,
    ahead: s.aheadDays,
    notice: s.noticeHours,
    days: s.week.map((d) => ({
      on: !!d,
      start: d?.start ?? 540,
      end: d?.end ?? 1020,
      pause: !!d?.breaks.length,
      from: d?.breaks[0]?.from ?? 750,
      to: d?.breaks[0]?.to ?? 810,
    })),
    off: s.off.map(({ start, end, hours }) => ({ start, end, all: !hours, ...hours })),
  };
}

export function toRequest(data, s) {
  const { section, policyVersion, version } = data;
  if (section === "appointments")
    return {
      section,
      policyVersion,
      data: {
        enabled: s.on,
        showIntroduction: s.showIntro,
        trigger: values(trigger, s.when),
        recipients: s.who.toLowerCase(),
        hostUserId: s.host === "assigned" ? null : s.host,
        platform: values(platform, s.platform),
        durationMin: parseInt(s.length, 10),
        allowPersonalDuration: s.personalDuration,
        allowOverride: { host: s.hostOverride, duration: s.durationOverride, platform: s.platformOverride },
        followUp: s.chase ? { days: parseInt(s.gap, 10), count: Number(s.max) } : null,
        portal: s.portal,
        otherParty: values(share, s.share),
      },
    };
  return {
    section,
    version,
    policyVersion,
    data: {
      zone: "Europe/London",
      personalDuration: s.personalDuration ? s.duration : null,
      beforeMin: s.pre,
      afterMin: s.post,
      dailyLimit: s.limit,
      noticeHours: s.notice,
      aheadDays: s.ahead,
      week: s.days.map((w) =>
        w.on
          ? {
              start: w.start,
              end: w.end,
              breaks: w.pause ? [{ from: w.from, to: w.to }] : [],
            }
          : null,
      ),
      off: s.off.map(({ start, end, all, from, to }) =>
        all ? { start, end } : { start, end, hours: { from, to } },
      ),
    },
  };
}

export function changeValues(s, o) {
  return {
    ...s,
    ...o,
    ...(o.platform === "Manual links" ? { when: "Manual", chase: false } : {}),
    ...(o.portal === false ? { share: "Private" } : {}),
  };
}

export function saleExamples(s, names, steps) {
  return Object.entries(names).map(([party, name]) => {
    if (!s.on) return { party, name, status: "Invitations paused" };
    if (s.platform === "Manual links") return { party, name, status: "Direct booking only" };
    const manual = s.when === "Manual" || (s.who !== "Both" && s.who !== party);
    const step = steps[party] ?? (!manual && ["On sale creation", "On handover"].includes(s.when) ? 1 : 0);
    return {
      party,
      name,
      step,
      status:
        step === 2
          ? "Appointment booked"
          : step
            ? "Awaiting booking"
            : manual
              ? "Ready to invite"
              : "Waiting for introduction",
      action:
        step === 2 ? null : step ? "Simulate booking" : manual ? "Send invitation" : "Complete introduction",
      info: step === 1 && s.chase ? "Follow-ups every " + s.gap + " · Maximum " + s.max : "",
    };
  });
}

const london = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const minutes = (iso) => {
  const [h, m] = london.format(new Date(iso)).split(":");
  return Number(h) * 60 + Number(m);
};

export function displayBookings(bookings, dateOf) {
  return bookings.map(({ start, until }) => ({
    date: dateOf(new Date(start)),
    from: minutes(start),
    to: dateOf(new Date(start)) === dateOf(new Date(until)) ? minutes(until) : 1440,
  }));
}
