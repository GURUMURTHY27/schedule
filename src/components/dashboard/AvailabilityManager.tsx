"use client";

import { useState } from "react";
import { Plus, Trash2, Loader2, Check } from "lucide-react";
import type {
  AvailabilityBreakDto,
  AvailabilityRuleDto,
  HostAvailabilityConfigDto,
  UnavailableDateDto,
} from "@/modules/availability/availability.types";
import { COMMON_TIMEZONES } from "@/shared/utils/timezone";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function AvailabilityManager({
  initialConfig,
}: {
  initialConfig: HostAvailabilityConfigDto;
}) {
  const [timeZone, setTimeZone] = useState(initialConfig.timeZone);
  const [bufferMinutes, setBufferMinutes] = useState(
    initialConfig.bufferMinutes
  );
  const [minNoticeMinutes, setMinNoticeMinutes] = useState(
    initialConfig.minNoticeMinutes
  );
  const [maxAdvanceDays, setMaxAdvanceDays] = useState(
    initialConfig.maxAdvanceDays
  );

  const [rules, setRules] = useState<AvailabilityRuleDto[]>(() => {
    const map = new Map(initialConfig.rules.map((r) => [r.dayOfWeek, r]));
    return DAY_NAMES.map((_, idx) => {
      const found = map.get(idx);
      return (
        found ?? {
          id: `temp-${idx}`,
          dayOfWeek: idx,
          isEnabled: idx >= 1 && idx <= 5,
          startTime: "09:00",
          endTime: "17:00",
        }
      );
    });
  });

  const [breaks, setBreaks] = useState<
    Array<Omit<AvailabilityBreakDto, "id"> & { id?: string }>
  >(initialConfig.breaks);

  const [unavailableDates, setUnavailableDates] = useState<
    UnavailableDateDto[]
  >(initialConfig.unavailableDates);

  const [newUnavailableDate, setNewUnavailableDate] = useState("");
  const [newUnavailableReason, setNewUnavailableReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateLoading, setDateLoading] = useState(false);

  const tzOptions = Array.from(new Set([timeZone, ...COMMON_TIMEZONES]));

  function updateRule(
    dayOfWeek: number,
    patch: Partial<AvailabilityRuleDto>
  ) {
    setRules((prev) =>
      prev.map((r) => (r.dayOfWeek === dayOfWeek ? { ...r, ...patch } : r))
    );
  }

  function addBreak() {
    setBreaks((prev) => [
      ...prev,
      { dayOfWeek: 1, startTime: "13:00", endTime: "14:00", label: "Break" },
    ]);
  }

  function removeBreak(index: number) {
    setBreaks((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    try {
      const res = await fetch("/api/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timeZone,
          bufferMinutes: Number(bufferMinutes),
          minNoticeMinutes: Number(minNoticeMinutes),
          maxAdvanceDays: Number(maxAdvanceDays),
          rules: rules.map((r) => ({
            dayOfWeek: r.dayOfWeek,
            isEnabled: r.isEnabled,
            startTime: r.startTime,
            endTime: r.endTime,
          })),
          breaks: breaks.map((b) => ({
            dayOfWeek: Number(b.dayOfWeek),
            startTime: b.startTime,
            endTime: b.endTime,
            label: b.label || null,
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        const detail = json?.error?.details?.[0]?.message;
        setError(detail || json?.error?.message || "Failed to save availability");
        return;
      }

      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch {
      setError("Network error while saving availability");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddUnavailableDate(e: React.FormEvent) {
    e.preventDefault();
    if (!newUnavailableDate) return;
    setDateLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/availability/unavailable-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: newUnavailableDate,
          reason: newUnavailableReason || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || "Failed to add unavailable date");
        return;
      }
      const created: UnavailableDateDto = json.data.unavailableDate;
      setUnavailableDates((prev) => {
        const filtered = prev.filter((u) => u.date !== created.date);
        return [...filtered, created].sort((a, b) =>
          a.date.localeCompare(b.date)
        );
      });
      setNewUnavailableDate("");
      setNewUnavailableReason("");
    } finally {
      setDateLoading(false);
    }
  }

  async function handleDeleteUnavailableDate(id: string) {
    const res = await fetch(`/api/availability/unavailable-dates/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setUnavailableDates((prev) => prev.filter((u) => u.id !== id));
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Availability
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure working hours, break windows, buffer times, and date
          overrides.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSaveConfig} className="space-y-6">
        {/* Scheduling Rules */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <h2 className="font-semibold text-slate-900">Scheduling Windows</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Host Time Zone
              </label>
              <select
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Buffer Time (minutes)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={bufferMinutes}
                onChange={(e) => setBufferMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Minimum Notice (minutes)
              </label>
              <input
                type="number"
                min={0}
                max={10080}
                value={minNoticeMinutes}
                onChange={(e) => setMinNoticeMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Max Advance Window (days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={maxAdvanceDays}
                onChange={(e) => setMaxAdvanceDays(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Weekly Hours */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-semibold text-slate-900">Weekly Working Hours</h2>
          <div className="divide-y divide-slate-100">
            {rules.map((rule) => (
              <div
                key={rule.dayOfWeek}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <label className="flex items-center gap-3 w-40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rule.isEnabled}
                    onChange={(e) =>
                      updateRule(rule.dayOfWeek, { isEnabled: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  <span className="text-sm font-medium text-slate-800">
                    {DAY_NAMES[rule.dayOfWeek]}
                  </span>
                </label>

                {rule.isEnabled ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={rule.startTime}
                      onChange={(e) =>
                        updateRule(rule.dayOfWeek, { startTime: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                    <span className="text-xs text-slate-400">to</span>
                    <input
                      type="time"
                      value={rule.endTime}
                      onChange={(e) =>
                        updateRule(rule.dayOfWeek, { endTime: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Unavailable</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Break Periods */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Break Periods</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Recurring daily breaks excluded from bookable slots.
              </p>
            </div>
            <button
              type="button"
              onClick={addBreak}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Break
            </button>
          </div>

          {breaks.length === 0 ? (
            <p className="text-sm text-slate-500">No recurring breaks configured.</p>
          ) : (
            <div className="space-y-2.5">
              {breaks.map((brk, index) => (
                <div
                  key={index}
                  className="flex flex-wrap items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3"
                >
                  <select
                    value={brk.dayOfWeek}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBreaks((prev) =>
                        prev.map((b, i) =>
                          i === index ? { ...b, dayOfWeek: val } : b
                        )
                      );
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {DAY_NAMES.map((name, idx) => (
                      <option key={name} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>

                  <input
                    type="time"
                    value={brk.startTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBreaks((prev) =>
                        prev.map((b, i) =>
                          i === index ? { ...b, startTime: val } : b
                        )
                      );
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="time"
                    value={brk.endTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBreaks((prev) =>
                        prev.map((b, i) =>
                          i === index ? { ...b, endTime: val } : b
                        )
                      );
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />

                  <input
                    type="text"
                    value={brk.label ?? ""}
                    placeholder="Label (e.g. Lunch)"
                    onChange={(e) => {
                      const val = e.target.value;
                      setBreaks((prev) =>
                        prev.map((b, i) =>
                          i === index ? { ...b, label: val } : b
                        )
                      );
                    }}
                    className="flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />

                  <button
                    type="button"
                    onClick={() => removeBreak(index)}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                    aria-label="Remove break"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Saving..." : "Save Availability Settings"}
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-sm text-emerald-700 font-medium">
              <Check className="h-4 w-4" />
              Saved & cache refreshed
            </span>
          )}
        </div>
      </form>

      {/* Unavailable Dates */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h2 className="font-semibold text-slate-900">Unavailable Dates</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Block specific dates for holidays, conferences, or time off.
          </p>
        </div>

        <form
          onSubmit={handleAddUnavailableDate}
          className="flex flex-wrap items-end gap-3"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Date
            </label>
            <input
              type="date"
              required
              value={newUnavailableDate}
              onChange={(e) => setNewUnavailableDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Reason (optional)
            </label>
            <input
              type="text"
              value={newUnavailableReason}
              onChange={(e) => setNewUnavailableReason(e.target.value)}
              placeholder="Academic Conference"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={dateLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Block Date
          </button>
        </form>

        {unavailableDates.length > 0 && (
          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
            {unavailableDates.map((u) => (
              <div
                key={u.id}
                className="py-2.5 flex items-center justify-between text-sm"
              >
                <div>
                  <span className="font-mono font-medium text-slate-800">
                    {u.date}
                  </span>
                  {u.reason && (
                    <span className="ml-3 text-slate-500">{u.reason}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteUnavailableDate(u.id)}
                  className="text-xs text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
