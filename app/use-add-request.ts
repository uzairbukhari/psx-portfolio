'use client';
import { useEffect, useEffectEvent } from 'react';

let handled = 0;

/** Runs `open` once for each new "add" request, also when the section was not on screen yet when it was asked for. */
export function useAddRequest(request: number, canEdit: boolean, open: () => void) {
  const run = useEffectEvent(() => {
    if (request <= handled || !canEdit) return;
    handled = request;
    open();
  });
  useEffect(() => run(), [request, canEdit]);
}
