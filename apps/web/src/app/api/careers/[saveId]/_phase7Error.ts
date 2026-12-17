import { NextResponse } from 'next/server';
import { ConcurrencyConflictError } from '@/server/db/client';

export function handlePhase7ApiError(error: any, fallbackMessage: string) {
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  const msg = error?.message || fallbackMessage;
  if (
    error instanceof ConcurrencyConflictError ||
    msg.includes('ConcurrencyConflict') ||
    msg.includes('ActiveMatchSessionPending') ||
    msg.includes('BatchSimulationInProgress') ||
    msg.includes('PostMatchProcessingPending')
  ) {
    return NextResponse.json({ error: msg }, { status: 409 });
  }
  if (msg.includes('not found') || msg.includes('NotFound')) {
    return NextResponse.json({ error: msg }, { status: 404 });
  }
  if (
    msg.includes('NotEmployed') ||
    msg.includes('ManagerUnemployed') ||
    msg.includes('AlreadyRetired') ||
    msg.includes('ManagerRetired') ||
    msg.includes('VacancyClosed') ||
    msg.includes('AlreadyEmployedAtClub') ||
    msg.includes('DuplicateApplication') ||
    msg.includes('InvalidOfferStatus') ||
    msg.includes('OfferExpired') ||
    msg.includes('InvalidRenewalOfferStatus') ||
    msg.includes('RenewalOfferExpired') ||
    msg.includes('DomainValidation')
  ) {
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ error: msg }, { status: 500 });
}
