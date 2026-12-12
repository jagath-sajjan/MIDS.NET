/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useEffect, useState } from 'react';
import {
  fetchServiceStatus,
  statusCheckIntervalMs,
  type ServiceStatus,
} from '../net/service-status.ts';

type ServiceStatusState = ServiceStatus & {
  checked: boolean;
};

const openStatus: ServiceStatusState = { halt: false, message: '', checked: false };

export function useServiceStatus(): ServiceStatusState {
  const [status, setStatus] = useState(openStatus);

  useEffect(() => {
    let active = true;
    const check = async (): Promise<void> => {
      try {
        const next = await fetchServiceStatus();
        if (active) {
          setStatus({ ...next, checked: true });
        }
      } catch {
        if (active) {
          setStatus({ halt: false, message: '', checked: true });
        }
      }
    };

    void check();
    const timer = window.setInterval(() => {
      void check();
    }, statusCheckIntervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return status;
}
