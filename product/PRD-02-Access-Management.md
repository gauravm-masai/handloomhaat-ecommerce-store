# HandloomHaat | Access Management

**PRD-02 · v1.0 · Final · 14 December 2026**

## 1. Purpose and scope

Access Administrators manage user accounts, roles and permissions. This PRD defines who can act, what they can do and which records they can access. PRD-01 covers customer registration and sign-in. Each business PRD defines its own workflows, approval rules and detailed permission list (view, edit, publish and so on). There is no single "admin" role: administrative work is split across staff roles, each with its own login.

## 2. Default permissions

Each row describes what that role grants on its own. An unlisted action is denied unless another permitted role grants it.

Shopper accounts and internal (staff and AI) accounts are completely separate. They have separate sign-in pages and data and share nothing. A person who works here and also shops holds two accounts, even with the same email.

| Role | Permitted actions | Boundary |
|---|---|---|
| Customer | Manage own profile, cart, wishlist, orders and tickets | Shopper accounts only; never combined with staff roles. Guest access and member benefits follow PRD-01 and PRD-05. Neither is a separate role. |
| Access Administrator | Manage accounts, roles, permissions and assignments | No business tasks, reports or customer order details. |
| Catalog Manager | Manage products, variants, categories, collections, prices, customisation options and publishing | No promotions or loyalty rules. |
| Artisan & Weaver Manager | Maintain all artisan records, product links and production updates | Can act for artisans without logins. |
| AI Customer Support Agent | Answer enquiries, manage routine cases, start packing and shipping for ready customised orders, raise refund requests and escalate exceptions | No human-only decisions or refund approvals. |
| Human Customer Support Executive | View all orders, manage escalations, fulfilment exceptions and refund requests; change non-financial settings | Customer details are read-only. No refund approval. |
| Marketing & Loyalty Manager | Manage content, campaigns, offers, rewards, membership and related analytics | Cannot change base product prices. |
| AI Finance Agent | Verify simulated payments, issue invoices and prepare refund requests | Cannot process refunds. |
| Human Finance Manager | Advise Customer Support on payment disputes process all refunds and change financial settings | Limited to the simulated finance workflows in PRD-07. |
| Artisan / Weaver | Edit own profile and manage assigned production work | Optional login. No access to other artisans’ records. |
| Business Owner | View business-wide dashboards, metrics and reports | Read-only. No operational or access-management privileges. |
| Mail Outbox | Read simulated emails: order messages, password reset links and staff set-password links, campaign and loyalty messages | A stand-in for email, not a person. No other access, and no other account can open the outbox. |

## 3. User journeys and acceptance checks

### J01 · Manage a user account

- [ ] Create a staff account with a name and email. A duplicate email points to the existing staff account without creating another.
- [ ] A new staff member receives a single-use set-password link in the Mail Outbox. The Access Administrator never sees the link or the password.
- [ ] Internal users have no self-service password reset. A staff member asks the Access Administrator, who triggers a single-use set-password link to the Mail Outbox without seeing it or the password.
- [ ] Find an account by name or identifier, edit its details and verify that its roles remain unchanged.
- [ ] Deactivate an account. Sign-in fails and the next action in an existing session is denied. Previous orders and work records remain intact.
- [ ] Reactivate a staff account and verify that only its current permissions apply. Deactivation does not delete the account.

### J02 · Configure roles and permissions

- [ ] View the 12 default roles and inspect the actions and record scope granted by each.
- [ ] Create a uniquely named custom role. It starts with no permissions. Grant catalog viewing and editing and verify publishing remains unavailable.
- [ ] Remove editing from that role. Verify the change applies to all assigned users on their next action unless another role grants editing.
- [ ] Before retiring a custom role, show affected users and require reassignment or explicit removal. Retired roles cannot be assigned again.

### J03 · Combine and revoke roles

- [ ] Assign Catalog Manager and Marketing & Loyalty Manager to one employee. Verify they can change a base price and create a coupon without switching accounts.
- [ ] Show each effective permission and the roles granting it. Removing one role preserves shared privileges and removes only those no longer granted.
- [ ] Remove the final business role. The employee loses business access without losing their account or prior work history.

### J04 · Keep access administration separate

- [ ] An Access Administrator can assign a catalog role to another employee but cannot edit a product, launch a campaign, approve a refund or open a sales dashboard.
- [ ] Reject attempts to grant an administrator business access through a second role, a custom role or an edit to an existing role. Apply the same restriction when assigning administration to a business user.
- [ ] There is one Access Administrator account. The role cannot be assigned to another account, and the administrator cannot change their own privileges or disable themselves. Explain the blocked action.
- [ ] The application offers no password reset for the Access Administrator, and no link for it reaches the Mail Outbox. The administrator asks the backend database engineer, who also resolves other problems with this account.
- [ ] The Mail Outbox role cannot be assigned, combined, edited or granted to a custom role. No administrator can change its account or password in the application.
- **Out of scope for this build**: detailed Mail Outbox workflows and message retention. It is a simulation.
- [ ] The first Access Administrator is created by the setup script with a strong, random password held only in an ignored environment file. It never appears in code, logs or the repository.

### J05 · Enforce access to the correct records

- [ ] A guest selecting cart, wishlist or any AI feature, including support chat, is prompted to sign in. Guests cannot create tickets. A signed-in customer cannot open another customer’s order or ticket.
- [ ] A guest or signed-in customer who types a staff page address, or calls a staff action directly, is refused. No data is returned or changed.
- [ ] A staff member who opens a page or action outside their roles by direct address is refused.
- [ ] A Human Customer Support Executive can list all orders. When a customised order is ready, the AI Customer Support Agent starts packing and shipping without a manual step. The customer sees the new status.
- [ ] An Artisan & Weaver Manager can maintain a profile without creating a login. Linking an optional login lets the artisan edit that same profile without approval. Neither change creates a duplicate.
- [ ] An artisan can update an assigned job but cannot update another artisan’s job. Record the actual editor for both manager and artisan changes.
- [ ] A Business Owner can read reports but cannot modify source records. Verify the same decision through navigation and a direct link.

### J06 · Separate AI actions from human decisions

- [ ] Human accounts cannot be assigned AI roles. Neither AI agent can sign in as staff, inherit human approval permissions or grant itself access.
- [ ] Support raises a refund request. It stays pending until a Human Finance Manager processes it. No AI agent can process it.
- [ ] A critical support case passes to a Human Customer Support Executive with its context. The support agent cannot resolve a human-only decision.
- [ ] Record the responsible agent and human separately when a case changes hands. A rejected action leaves the underlying record unchanged.

### J07 · Verify access changes

- [ ] For account status, role assignment and permission changes, record who changed what, when, the affected user or role, and the previous and new values.
- **Out of scope for this build**: screens that show change history. Changes are still recorded, and past entries cannot be edited.

### J08 · Keep sign-in safe

These are common safeguards chosen for this product. They are not a copy of Amazon's rules, which Amazon does not publish in full.

- [ ] Passwords need at least 8 characters. Common passwords are refused. Passwords are stored only as salted hashes.
- [ ] After 10 failed attempts in a row, sign-in for that account pauses for 15 minutes. Sign-in and password reset messages do not reveal whether an account exists. Registration does (J09).
- [ ] Customer password reset links and staff set-password links work once and expire after 30 minutes. Changing a password ends other sessions.
- [ ] Customers stay signed in for up to 30 days. Staff sessions end after 30 minutes without activity and after 8 hours at most.
- [ ] Changing a password or deleting an account asks for the current password again.

### J09 · Delete or deactivate an account

- [ ] Only customers can delete their account, and only with no active orders (not yet delivered or cancelled, or with an open return or refund).
- [ ] In this build, deletion deactivates the account. Sign-in and existing sessions stop working, and no data is moved or erased at that point.
- [ ] Before confirming, tell the customer that the account will be deactivated, that they cannot register again with the same email, and that all their data will be deleted after the regulatory period of 8 years.
- [ ] Each deactivated account records its erase-after date, 8 years later (a setting).
- [ ] Reviews and ratings stay on the product, shown as "Former customer". Review photos are hidden.
- [ ] Orders, invoices and payments of deactivated accounts stay in sales and finance records.
- [ ] An email that already has a customer account, active or deactivated, cannot be registered again. Say that the email already exists and cannot be used again.
- **Out of scope for this build**: reactivating a deactivated customer account.
- [ ] Staff accounts can be deactivated, never deleted.

### J10 · Change store settings

- [ ] The Human Finance Manager changes financial settings: GST rate, stitching minimum and percentage, and custom colour percentage.
- [ ] Human Customer Support changes all other settings: packing wait, shipping step time, delivery estimate days, daily AI and try-on limits, end-of-day shipping time and retention years.
- [ ] Refuse other roles. A change applies to new orders only and is recorded with who made it and when.
