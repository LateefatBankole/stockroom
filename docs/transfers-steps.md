# Transfers: allowed steps

Statuses: DRAFT -> DISPATCHED -> RECEIVED

DRAFT -> DISPATCHED, by a user at the SENDING site
- Picks batches earliest-expiry-first (R28). Skips expired (R29) and recalled or blocked batches.
- Posts TRANSFER_OUT to the ledger for each batch.
- Stock is now "in transit": at neither site (R19).

DISPATCHED -> RECEIVED, by a user at the DESTINATION site
- Records the quantity that actually arrived.
- Posts TRANSFER_IN for each batch.
- A shortfall needs a reason. More than 2% of the quantity sent also needs a manager's note (BRD rule 5).

Rejected by the API (the illegal steps):
- Receiving a transfer that was never dispatched
- Receiving twice (BRD acceptance test 6), even in parallel
- Dispatching twice, or dispatching more than the sender has
- Receiving at a site that is not the destination
- Another company's transfer returns "not found"

In transit = quantity dispatched minus quantity received, on transfers in the DISPATCHED state.
