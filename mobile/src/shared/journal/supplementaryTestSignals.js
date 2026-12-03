function uuid() {
    if (globalThis.crypto?.randomUUID)
        return globalThis.crypto.randomUUID();
    // Correlation IDs are not credentials. Some RN runtimes do not expose Web Crypto.
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = Math.floor(Math.random() * 16);
        return (c === "x" ? r : (r & 3) | 8).toString(16);
    });
}
export function createSupplementarySignals(transport) {
    const requestId = uuid();
    let sessionId;
    let sequence = 0;
    let pending = [];
    let active = false, running = false, stopped = false, failures = 0;
    let retry;
    async function flush() {
        if (!active || stopped || running || !pending.length)
            return;
        clearTimeout(retry);
        retry = undefined;
        running = true;
        try {
            if (!sessionId) {
                const session = await transport.open(requestId);
                if (!session.id)
                    throw new Error("Missing observation session");
                sessionId = session.id;
            }
            while (active && pending.length) {
                const batch = pending.slice(0, 50);
                const receipts = await transport.send(sessionId, batch);
                const acknowledged = new Set(receipts
                    .filter((a) => batch.some((e) => a.clientEventId === e.clientEventId &&
                    a.sequence === e.sequence))
                    .map((a) => a.clientEventId));
                pending = pending.filter((e) => !acknowledged.has(e.clientEventId));
                if (acknowledged.size !== batch.length)
                    throw new Error("Incomplete observation acknowledgement");
            }
            failures = 0;
        }
        catch (error) {
            const status = error?.status;
            if (status &&
                status >= 400 &&
                status < 500 &&
                ![408, 429].includes(status)) {
                stopped = true;
                pending = [];
            }
            else if (active && failures < 3) {
                retry = setTimeout(() => {
                    void flush();
                }, [1000, 3000, 10000][failures++]);
            }
        }
        finally {
            running = false;
        }
    }
    return {
        record(type, questionId) {
            if (stopped ||
                !active ||
                !["QUESTION_OPENED", "ANSWER_CHANGED"].includes(type) ||
                !Number.isSafeInteger(questionId) ||
                questionId <= 0 ||
                sequence >= 5000)
                return;
            // Переполненная очередь выбрасывает событие, но его номер расходуется: сервер видит
            // разрыв и пишет «история неполная», а не молча считает её полной.
            if (pending.length >= 500) {
                ++sequence;
                return;
            }
            pending.push({
                clientEventId: uuid(),
                sequence: ++sequence,
                type,
                questionId,
                clientTime: new Date().toISOString(),
            });
            void flush();
        },
        resume() {
            active = true;
            failures = 0;
            void flush();
        },
        pause() {
            active = false;
            clearTimeout(retry);
            retry = undefined;
        },
        flush,
    };
}
