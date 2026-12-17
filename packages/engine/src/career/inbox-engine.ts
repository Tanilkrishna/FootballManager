import type {
  CareerInboxMessage,
  InboxActionStatus,
  InboxDecisionType,
  InboxMessageCategory,
  InboxMessagePriority,
} from './career-types.js';

export class InboxEngine {
  /**
   * Appends a notification idempotently using `eventKey`.
   * If a message with the same `eventKey` already exists, no duplicate is added.
   */
  public static addMessage(
    inbox: CareerInboxMessage[],
    processedEventKeys: string[],
    params: {
      eventKey: string;
      category: InboxMessageCategory;
      date: string;
      title: string;
      content: string;
      actionUrl?: string;
      actionLabel?: string;
      metadata?: Record<string, unknown>;
      priority?: InboxMessagePriority;
      decisionType?: InboxDecisionType;
      operationId?: string;
      actionStatus?: InboxActionStatus;
      mandatory?: boolean;
      deadlineDate?: string;
    }
  ): CareerInboxMessage | null {
    if (processedEventKeys.includes(params.eventKey) || inbox.some((m) => m.eventKey === params.eventKey)) {
      return null;
    }

    const msg: CareerInboxMessage = {
      id: `msg_${params.eventKey}`,
      eventKey: params.eventKey,
      category: params.category,
      date: params.date,
      title: params.title,
      content: params.content,
      read: false,
      actionUrl: params.actionUrl,
      actionLabel: params.actionLabel,
      metadata: params.metadata,
      priority: params.priority,
      decisionType: params.decisionType,
      operationId: params.operationId,
      actionStatus: params.actionStatus,
      mandatory: params.mandatory,
      deadlineDate: params.deadlineDate,
    };

    processedEventKeys.push(params.eventKey);
    inbox.unshift(msg);
    // Keep inbox bounded to latest 200 messages while preserving processedEventKeys for idempotency
    if (inbox.length > 200) {
      inbox.length = 200;
    }
    return msg;
  }

  public static markRead(inbox: CareerInboxMessage[], messageId: string): boolean {
    const msg = inbox.find((m) => m.id === messageId);
    if (!msg) return false;
    msg.read = true;
    return true;
  }

  public static markUnread(inbox: CareerInboxMessage[], messageId: string): boolean {
    const msg = inbox.find((m) => m.id === messageId);
    if (!msg) return false;
    msg.read = false;
    return true;
  }

  public static markAllRead(inbox: CareerInboxMessage[]): number {
    let count = 0;
    for (const msg of inbox) {
      if (!msg.read) {
        msg.read = true;
        count++;
      }
    }
    return count;
  }

  public static resolveDecision(
    inbox: CareerInboxMessage[],
    messageOrOperationId: string,
    status: InboxActionStatus,
    resolvedAt: string,
    resolvedAction?: string
  ): CareerInboxMessage | null {
    const msg = inbox.find(
      (m) =>
        m.id === messageOrOperationId ||
        (m.operationId === messageOrOperationId &&
          (m.actionStatus === 'PENDING' || m.actionStatus === 'COUNTERED'))
    );
    if (!msg) return null;
    msg.actionStatus = status;
    msg.resolvedAt = resolvedAt;
    if (resolvedAction) msg.resolvedAction = resolvedAction;
    return msg;
  }

  public static expireStaleDecisions(inbox: CareerInboxMessage[], currentDate: string): number {
    let count = 0;
    for (const msg of inbox) {
      if (
        msg.decisionType &&
        (msg.actionStatus === 'PENDING' || msg.actionStatus === 'COUNTERED') &&
        msg.deadlineDate &&
        currentDate > msg.deadlineDate
      ) {
        msg.actionStatus = 'EXPIRED';
        msg.resolvedAt = currentDate;
        msg.resolvedAction = 'EXPIRED';
        count++;
      }
    }
    return count;
  }

  public static findMandatoryBlockingDecisions(
    inbox: CareerInboxMessage[],
    currentDate: string
  ): CareerInboxMessage[] {
    return inbox.filter(
      (m) =>
        m.mandatory === true &&
        Boolean(m.decisionType) &&
        (m.actionStatus === 'PENDING' || m.actionStatus === 'COUNTERED') &&
        (!m.deadlineDate || currentDate <= m.deadlineDate)
    );
  }
}
