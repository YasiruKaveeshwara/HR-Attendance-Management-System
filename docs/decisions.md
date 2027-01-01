# Product Decisions

| ID | Decision | Implementation rule |
|---|---|---|
| DEC-01 | Two roles only | Use `ADMIN` and `EMPLOYEE`. |
| DEC-02 | No public registration | Only administrators create employee accounts. |
| DEC-03 | One user collection | Administrators and employees share `users`; role differentiates them. |
| DEC-04 | Separate attendance collection | Store each work session as one attendance document. |
| DEC-05 | Server-generated timestamps | Create attendance timestamps with the backend. Ignore client timestamps. |
| DEC-06 | UTC persistence | Persist MongoDB dates as UTC instants. |
| DEC-07 | Organization timezone | Use `APP_TIME_ZONE`; default to `Asia/Colombo`. |
| DEC-08 | Daily grouping | Group sessions by local check-in date in `APP_TIME_ZONE`. |
| DEC-09 | Incomplete sessions | An active session has `checkInAt` and no `checkOutAt`; exclude it from completed totals. |
| DEC-10 | One active session maximum | Enforce in service logic and with a MongoDB partial unique index. |
| DEC-11 | Soft deactivation | Set `isActive=false`; never delete employees or attendance history. |
| DEC-12 | Deactivation with active session | Reject deactivation with HTTP 409 until the employee checks out. |
| DEC-13 | Generated employee ID | Generate unique `EMP-` IDs in the backend with collision retry. |
| DEC-14 | Temporary password | Generate with Node crypto and return the raw password once; store only bcrypt hashes. |
| DEC-15 | Temporary password state | Set `mustChangePassword=true` and restrict the employee to required auth endpoints. |
| DEC-16 | Report totals | Sum duration milliseconds, then format the final total for display. |
| DEC-17 | Inactive employee reports | Continue to include inactive employees in historical reports. |
| DEC-18 | Attendance correction | Do not add manual attendance edit or delete workflows. |
| DEC-19 | Missing attendance day | Do not infer absence or leave from a day without records. |
| DEC-20 | No salary | Do not derive salary from attendance data. |
| DEC-21 | No location tracking | Do not collect or store GPS/location data. |
| DEC-22 | API is authority | Use backend identity and authorization; frontend checks are presentation only. |

Any change to overnight sessions, roles, attendance editing, employee reactivation, email delivery, report filters, or production authentication topology requires developer approval.
