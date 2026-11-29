# Sprint shortcuts

Everything left out or simplified to reach the demo on Tue 2026-11-10. Each row says what the demo does instead and how to restore it in hardening.

## Removed from the Figma Login frame (241:1732, DEC-034)

| Element | Figma node | Instead | To restore |
| --- | --- | --- | --- |
| Stock photo in the right panel | 241:1101, overlay 241:1102 | A plain panel in the `nav` token | Get a licensed or client photo, add it to the panel with the overlay token |
| RIC emblem | 241:1100 | The word RICPORTAL only | After client approval (DESIGN_LANGUAGE rule 10), add the image next to the title |
| "Forgot password?" link | 241:1111 | Nothing; the approver resets passwords (BR-05, A-13) | Only if the client wants email later; a change request |
| Terms checkbox | 241:1117, 241:1118 | Nothing | Needs terms text from the client, then a required Checkbox on sign-up |
| "Email Address" label | 241:1108, 241:1106 | "Username" | Only if accounts move to email; a change request |

## Sprint plan CUT lists, applied from the start

| Stage | Cut item | What stays | To restore |
| --- | --- | --- | --- |
| S2 | Progress tab UI (built in Polish Round 3, D10, on Child's Record) | The progress API (create, list, edit, soft delete) | A tab like Home visits |
| S2 | Previous school year view | Built in F3 as year cards; J3(c) (DEC-060) adds the School year selector and the read-only notice | Done |
| S2 | Admin students-by-center screen | The API: `GET /api/students?centerId=`, summary and Child's Record reads for the Admin. The nav item is removed | A page with a center select and a read-only table |
| S3 | Replacing overlapping menu dates | Restored in J3(a) (DEC-058): replace after an explicit tick, refused on dates with Purchase Requests | Done |
| S3 | Calendar week view | Month on desktop, list on phones | A FullCalendar view button |
| S4 | Rate setting screen | Restored in J3(b) (DEC-059): System Settings on the Admin Profile | Done |
| S4 | Today's Feeding card on the Teacher home | The Calendar page | A card on the home page reading the calendar API |
| S4 | Autosave retry polish | Restored in J3(d) (DEC-061): automatic tries after 2, 4 and 8 s, and at once when the connection returns; Retry stays on the row | Done (no retry-all button) |
| S5 | Transmittal Checklist beyond the placeholder | A clean page titled "layout pending the official copy" (A-09) | The real layout from a clear copy |
| S5 | Admin queue filters | Restored in J3(e) (DEC-062): status, center (Admin) and month | Done |

## Student screens compared with Figma (258:5447, 78:260)

| Figma element | Instead | To restore |
| --- | --- | --- |
| Add enroll form: facility location, nickname, Jr/Sr, birth registered, birth place, home address, family members, disabilities, past ECCD experience, participation fee and other sections | Built in F3, stored in `profile_extra` and optional (D9, DEC-039) | Confirm with the client (docs/ui-specs/student-form.md), then make the agreed fields required |
| Student ID column (RIC 25-001) | A display code from the school year and row id (DEC-039), not stored | Decide a numbering rule with the client |
| Export List button | Not built; not in the sprint scope. The Enrollment Form PDF lists the children | A CSV or PDF export |
| Lists of earlier years (Student List for 2025, 2024...) | Built in F3 as Figma's cards with View All; earlier rows are read-only | Nothing |
| Site footer with contact and quick links | Built in F1 | Nothing |

## Purchase Request screens compared with the phase 5 layout

| Phase 5 item | Instead | To restore |
| --- | --- | --- |
| Editor rows inside the ledger table, with cards under 768 px | Since F2 the Figma table with a pencil on each row; the fields open under the row. LedgerTable is used for the read-only view (locked days and the Admin) | Nothing |
| Progress bar on the budget line | Restored in J3(d) (DEC-061): a bar of the share used, and the amount left or over | Done |
| Searchable multi-select of Parents | Since F2 the week team dropdowns and the day checkboxes (D4) | Add a search box if a center has many parents |
| Automatic retry when the connection returns | Restored in J3(d) (DEC-061): the online event sends failed rows again | Done |
| Replace-import guard (BR-08) | Built in J3(a) (DEC-058): checked in the preview and again inside the save transaction | Done |
| Parents panel in Figma 393:1133 (Parents assigned) | Shown since F2 (D2) | Nothing |

## Liquidation compared with phase 6

| Phase 6 item | Instead | To restore |
| --- | --- | --- |
| Signatories settings screen and endpoint | Restored in J3(b) (DEC-059): `GET/PATCH /api/settings` and System Settings on the Admin Profile; the PDFs read the same keys | Done |
| Blocking days link back to their day panels | A plain list of the days in the confirm dialog | Links that open the day panel |
| report_versions table | A version number on the report, and one snapshot per version | Add with file uploads (Objective 3) |

## Demo polish (D10 and F1)

| Item | What the demo does | To restore or finish |
| --- | --- | --- |
| Photo and emblem on Login | Restored with the client's permission (DEC-037); the first table's rows for them no longer apply | Nothing |
| Teacher SUBMIT REPORT | A "Coming soon" page (Objective 3). The liquidation Submit Report stays in the Calendar overlay | Build with file uploads in Objective 3 |
| Admin DASHBOARD | Real counts (F4) | Nothing further for the demo |
| Admin REPORTS | The liquidation queue only | Add the enrollment and accomplishment reports in Objective 3 |
| Teacher REPORT STATUS | Own liquidation submissions with status | Same |
| Teacher ADMIN FEEDBACK | Feedback on returned reports (F5) | Same |
| Notification bell with a count | Left out; there are no notifications | Build notifications if the client asks |
| Profile report cards, activity lists, date of birth, address, two-factor, sessions | Left out; only the D11 fields are shown | A change request with the client |
| Footer Facebook and Gmail icons | Shown as images; no Facebook address is in Figma | Link them when the client gives the page |

## Polish Round 2 (G2)

| What | Instead | To finish |
| --- | --- | --- |
| Cards ENROLLMENT REPORTS SUBMITTED and ACCOMPLISHMENT REPORTS SUBMITTED | Real database counts, always 0 until Objective 3 creates these report types | Objective 3 |
| Profile widgets in 88:695: Total Enrolled Students and report cards, Recent Submitted Reports, Recent Status Activity | Left out of Profile. The Teacher's counts are on Home | A change request with the client |
| Figma's Upload panel says PDF, DOCX, XLSX | The panel says .xlsx, because the importer reads only the DSWD Excel file (DEC-045) | Change the importer if the client needs the other formats |
| Figma's Admin quick actions: Send Feedback, Monitor Enrolled Students, Review Applications | The existing four tiles stay, because the Admin has no such pages | A change request with the client |
| Figma's Recent Reports tabs on the Admin dashboard (Enrollment, Accomplishment) | One list, because only liquidation reports exist | Objective 3 |
| Figma's Email and Date Approved columns on RIC Teachers | Username and Last Login stay in the table; email and registration date are on View Profile | Move them if the client asks |

## Polish Round 2 (G3)

| What | Instead | To finish |
| --- | --- | --- |
| Figma's Report Tracking steps with a date each (Submitted, Pending, Returned for Revision) | The latest report's submitted date and current status | Return review dates in the report list |
| Figma's Export List on Enrolled Students | The Enrollment Form button stays, which gives the agreed PDF | A change request with the client |
| Figma's Report Status filters by report type, year and search; Recent Status Activity | Status filter only; no activity data exists | Objective 3 |
| Figma's Admin Feedback extras: Approved with Remarks, Resolved, filters, timeline, Feedback Guide, activity | Left out, as DEC-041 says, because no data exists before Objective 3 | Objective 3 |
| Figma's Assign Parents dialog beside the calendar | Centered in the content area, as D4 says | None |
