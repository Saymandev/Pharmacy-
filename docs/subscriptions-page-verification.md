# Subscriptions verification

Cloud verification on 23 November 2026 used backend `33fa77e`.
The subscription details read the stored agreement snapshot. Operators with
billing-read capability can open billing for that same shop. Billing permissions,
current revision checks and invoice funding rules still govern any settlement.
Immediate cancellation now asks for confirmation and shows the submitted reason.

- The subscription directory Chromium harness verified server search, filters,
  paging, page shrink recovery, anchored popover geometry, nested select,
  Escape and click-away dismissal, read-only agreement preview and revoked access.
- The commercial Chromium harness verified authorized shop billing navigation,
  trial assignment, same-key retry after an uncertain result, period-end
  cancellation and Escape from immediate cancellation without a POST.
- The Billing Chromium harness verified manual verification, allocation and
  settlement through the existing shop billing workflow. Browser tests use the
  real Next BFF and synthetic HTTP upstreams.
- The backend compiled and passed 173 tests against a new disposable PostgreSQL
  cluster, including scheduling, complimentary renewal, trial/grace changes,
  cancellation, commercial permissions and billing ledger controls.
- Scoped ESLint and the frontend production build passed. Inspected the
  agreement and cancellation captures. The directory harness checked the
  Banglish dark mobile layout.

Hosted UAT remains pending. Cross-shop invoice, payment, credit, refund and
allocation queues and platform reconciliation are tracked under Billing.
