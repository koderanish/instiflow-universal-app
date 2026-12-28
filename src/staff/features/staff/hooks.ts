import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { dutiesApi, payApi, staffApi } from '@staff/api/services';
import type { ScanLocation, ScanLocationStatus } from '@staff/api/services/staff.service';
import type { ScanQrResult } from '@staff/lib/attendance-qr';
import { readTrip, subscribeTrip } from '@staff/tracking/trip';
import type { TripState } from '@staff/tracking/rules';

export const keys = {
  attendance: (month: string | undefined) => ['attendance', month ?? 'current'] as const,
  route: ['my-route'] as const,
  pay: ['my-pay'] as const,
  duties: ['my-duties'] as const,
  dutyWallet: ['my-duty-wallet'] as const,
};

/** The staff member's own payslips, every status, newest first. */
export const useMyPay = () => useQuery({ queryKey: keys.pay, queryFn: () => payApi.mySlips() });

/** The staff member's own assigned duties, newest first. */
export const useMyDuties = (enabled = true) =>
  useQuery({ queryKey: keys.duties, queryFn: () => dutiesApi.myDuties(), enabled });

/** The staff member's payroll-linked duty allowance wallet. */
export const useMyDutyWallet = (enabled = true) =>
  useQuery({ queryKey: keys.dutyWallet, queryFn: () => dutiesApi.myWallet(), enabled });

export const useAcceptDuty = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => dutiesApi.acceptDuty(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.duties });
      void queryClient.invalidateQueries({ queryKey: keys.dutyWallet });
    },
  });
};

export const useMyAttendance = (month?: string, enabled = true) =>
  useQuery({ queryKey: keys.attendance(month), queryFn: () => staffApi.myAttendance(month), enabled });

/** Null data with a 404 means the driver has no route yet: do not keep retrying that. */
export const useMyRoute = (enabled: boolean, refetchInterval: number | false = false) =>
  useQuery({ queryKey: keys.route, queryFn: () => staffApi.myRoute(), enabled, retry: false, refetchInterval });

export const useMarkStopStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ stopId, status }: { stopId: number; status: 'arrived' | 'departed' }) =>
      staffApi.markStopStatus(stopId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.route });
    },
  });
};

export interface ScanAttendanceInput {
  token: string;
  location: ScanLocation | null;
  locationStatus: ScanLocationStatus;
}

/** Scan the Principal's dynamic QR (check-in / check-out decided by backend). */
export const useScanAttendanceQr = () => {
  const queryClient = useQueryClient();
  return useMutation<ScanQrResult, Error, ScanAttendanceInput>({
    mutationFn: (input: ScanAttendanceInput) => staffApi.scanAttendanceQr(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attendance'] }),
  });
};

/** The trip in progress, updated instantly on start/stop and refreshed periodically while open. */
export const useActiveTrip = (refreshMs = 10_000) => {
  const [trip, setTrip] = useState<TripState | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const next = await readTrip();
      if (!alive) return;
      setTrip(next);
      setReady(true);
    };
    void load();
    const unsub = subscribeTrip((next) => {
      if (!alive) return;
      setTrip(next);
      setReady(true);
    });
    const id = setInterval(() => void load(), refreshMs);
    return () => {
      alive = false;
      unsub();
      clearInterval(id);
    };
  }, [refreshMs]);
  return { trip, ready };
};
