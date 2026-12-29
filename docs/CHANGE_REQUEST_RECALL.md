# Change request: batch recall (Meera Kulkarni, Operations Head)

> "I need to be able to enter a batch as recalled and have it blocked everywhere at once, including whatever is on the van, with a list of where every strip is so the stores can pull it."

## What changes
- A recall is entered for a medicine and batch number. It covers every pack variant with that batch number. Only administrators and pharmacists at head office (the warehouse) can enter or lift one. Counter staff and store pharmacists cannot.
- The batch is blocked for issue and dispatch at every site at once, even if someone bypasses the screen.
- Stock on the van is flagged as recalled. It is received at the shop, recorded in stock so the numbers stay true, and stays blocked. A supplier delivery for a recalled batch is also received marked recalled.
- A recall can be lifted. The lift records who, when and why, and the original recall stays on record.
- One pull list per recall: one page per shop and one for the van, on the transfer-note letterhead, with batch number, medicine name and recall date at the top of every page.
- After the pull, recalled stock is returned to the supplier or written off as ledger movements, each with a reason.

## Effort
Estimated 2 to 3 working days for the team, including "after the pull". Replied to the client in week 3. The client accepted the points and the two-part plan. Built in PRs #7 (batch block), #9 (van), #10 (recall), #12 (receiving into recalled batches) and #13 (print view).

## Risk
- It touches the stock-posting code every issue and transfer goes through. Mitigation: all existing tests re-run, plus new tests that a recalled batch cannot be issued or dispatched.
- The van part depends on transfers. Transfers are built and merged.
- Billing stays in the client's old program, so the list shows what was issued by shop and date, not to which customer.
- Stock loaded from the client file has placeholder batch numbers, so it cannot be matched to a manufacturer's notice until the shops give the real numbers. The client is asking the Chief Pharmacist.
- The shared test server was down. The recall check on it is set for Tuesday 29 December, 6:00 pm.

## Status at 27 December 2026
Built, merged and unit-tested against a mocked database. Not yet shown end to end on a real database or on the shared test server. The client will not use it in the shops until it is shown on the test server. The printable pull list is planned to be ready for the shops on Wednesday 30 December, if Tuesday's check passes.
