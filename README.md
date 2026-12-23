# Job application autofill

[Install in Violentmonkey](https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js)

First phone test: open the install link in Firefox and confirm Install. If Firefox displays source instead, copy the link into Violentmonkey's dashboard → + → Install from URL. Reload an application page after installation.

Version 0.5.0 fills William Seipp and the LinkedIn, GitHub and Lattice project links supplied in chat and verified against his résumé. Personal Website, Website and Project URL fields use https://latticeplatform.io/. GitHub fields use the GitHub profile. Portfolio and mixed link prompts remain manual. Links require no setup. Saved link overrides from 0.2.0 take precedence. The optional Edit application links menu still supports overrides, with a blank value disabling that link.

Explicit U.S. work eligibility questions receive Yes. Explicit visa sponsorship questions receive No. Recognized inputs, native dropdowns, radio buttons, checkbox groups, Ashby Yes/No buttons and accessible searchable dropdowns are supported. Greenhouse dropdowns require mouse-up and key-up events in addition to the usual input events. Existing values and user edits are preserved. Nothing submits automatically. The public script contains the ordinary application defaults below. Demographic answers and résumé bytes stay in private browser storage.

## Agreed application answers

| Field | Automatic answer |
| --- | --- |
| Professional software development experience | 0 years, including a suitable zero-year dropdown bucket |
| Notice period | None, or 0 for a numeric field |
| Remote availability | Immediately / earliest mutually agreed start date |
| Explicit earliest available date | Today in the browser's local time, when no Seattle onsite relocation is indicated |
| Seattle onsite or hybrid availability | Available after arranging relocation, with timing to be discussed |
| Seattle relocation | Yes, when Seattle appears in the question or the top of the listing |
| Travel | Yes, as required; 100% when a percentage is requested |
| Referral source | Web search, with equivalent internet-search options accepted |
| Current security clearance | No; eligibility to obtain one remains manual |
| Highest degree earned / default education row | Bellingham Technical College, Associate of Applied Science, Computer Networking |
| George Mason education row | George Mason University, Some college, no degree, Computer Science |

Existing school names determine which degree and major to use. Two blank school rows default to BTC followed by George Mason. The script does not add rows. An unknown school, ambiguous dates or missing truthful option stays manual. A standalone Start date can belong to education or employment history, so it stays manual. Education attendance and graduation dates remain unconfirmed and are never supplied.

Specific technology-year questions, written responses, numeric salary, non-U.S. authorization, clearance eligibility, relocation outside Seattle and unmatched options remain manual. If a dropdown lacks a web-search choice, the script does not substitute Indeed, LinkedIn or Other.

## Private demographic profile

Open Violentmonkey → Import private application profile on an enabled application page. Choose the prepared private JSON file once, then reload the application. The answers persist across later applications and userscript updates. They are not part of this public repository. Forget private application profile removes the saved preferences for subsequent fills; reload other open application tabs to clear their in-memory copies.

The profile supports gender, race selection preference, veteran status and disability status. Race selection prefers a combined multiracial option when available, otherwise both approved race options for a multiple-choice control, otherwise the approved single-choice fallback. An existing selection is preserved. Distinct ethnicity questions are left unanswered unless the profile supplies an applicable answer. Unsupported options remain manual.

Enabled hosts: Greenhouse, Workable, Ashby, Lever, Workday (`myworkdayjobs.com`), SmartRecruiters, iCIMS Pinpoint, Gem, and the Tek4Real and Rezifi careers paths. These are candidate hosts, not a guarantee that every form works. Custom company domains and shadow DOM need future iteration. Embedded supported frames can run the script too.

## Update workflow

Edit `autofill.user.js`, increase `@version`, and publish to `main`. Keep the filename, `@name`, `@namespace` and `@downloadURL` stable. On the phone, use Violentmonkey's Check for updates, then reload the application. Automatic checks also work when enabled; GitHub may briefly cache the previous version. Installed code runs from Violentmonkey's local copy.

## Résumé upload experiment

On an enabled application page, open Violentmonkey → Save résumé for automatic uploads. A panel opens on the page. Choose the default William_Seipp_Resume.pdf from Drive if the device picker offers it, or download it from Drive and choose it from Downloads. The PDF is selected once and saved privately in Violentmonkey storage. It is never included in this repository. This is a local snapshot and does not sync subsequent Drive changes. Choose a new PDF through the same menu to replace it.

The script attaches that saved PDF when it finds exactly one empty upload input identified as a résumé or CV. It dispatches input/change events for the site to process. It skips existing files, cover letters, photos, references, incompatible file types and ambiguous uploads. A site may upload the file immediately upon attachment. Nothing clicks Submit. Review the site's attachment display before submitting.

Missing or invalid storage, unsupported browser APIs and attachment failures are isolated from ordinary form filling. The script attempts each input once to avoid loops if the site rejects or the user clears a file. Forget saved résumé deletes the saved copy, while attachments already present on other open pages remain. Reload other pages after forgetting to stop their in-memory copies being used.

PDFs up to 5 MB are supported. Larger files, generic upload widgets, drop zones without a file input, shadow DOM and site-specific upload APIs remain unverified or manual. The current menu has no way to verify the site's server accepted a file. This experiment checks assignment and events, not backend acceptance.

## Status and next step

Run `python3 check.py`, `python3 check_resume.py`, `python3 check_answers.py` and `node --check autofill.user.js`. Optionally run `python3 check_resume.py --pdf /private/path/resume.pdf` to check exact private PDF bytes. Firefox fixtures cover the default links, authorization, salary, education rows, availability, travel, referral source, private demographic import, radio groups, native and searchable dropdowns, excluded questions, existing answers, cleared fields, saved PDF import and attachment, delayed inputs, invalid storage, missing APIs and rejected uploads. Workable, Greenhouse and Ashby-style fixtures reproduce the inspected control differences. Live Chrome checks verified Workable sponsorship radio buttons and Greenhouse sponsorship dropdown selection without submitting either application. Android, installed Violentmonkey storage and real-site upload acceptance remain unverified.

Required free-text salary expectation fields receive the approved response: “Open to compensation within the posted range, depending on responsibilities and the overall package.” Optional, numeric, hourly and minimum salary questions remain manual. Numeric input modes, patterns, short limits and comboboxes are excluded.

Email and phone remain handled by browser autofill. The script never writes these fields.

Next, check for version 0.5.0 on Android, import the private demographic profile and save the résumé PDF once. Review a live application without submitting. The selected Drive PDF was downloaded privately and matched the local test PDF byte for byte. Private review notes and the prepared profile live outside Git under ~/.local/share/job-application-autofill/. Capture a failing field's exact wording and URL for further site adapters.
