# Job application autofill

[Install in Violentmonkey](https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js)

First phone test: open the install link in Firefox and confirm Install. If Firefox displays source instead, copy the link into Violentmonkey's dashboard → + → Install from URL. Reload an application page after installation.

Version 0.4.0 fills William Seipp and the LinkedIn, GitHub and Lattice project links supplied in chat and verified against his résumé. Personal Website, Website and Project URL fields use https://latticeplatform.io/. GitHub fields use the GitHub profile. Portfolio and mixed link prompts remain manual. Links require no setup. Saved link overrides from 0.2.0 take precedence. The optional Edit application links menu still supports overrides, with a blank value disabling that link.

Native select boxes with explicit U.S. work eligibility questions receive Yes. Explicit visa sponsorship questions receive No, based on William's statement of U.S. citizenship. Custom dropdowns, radio buttons, other countries, clearance, mixed questions and paragraph answers remain manual. Existing values and user edits are preserved. Nothing submits automatically. The public script contains these application defaults. Keep additional private details and credentials outside Git.

Enabled hosts: Greenhouse, Workable, Ashby, Lever, Workday (`myworkdayjobs.com`), SmartRecruiters, iCIMS Pinpoint, Gem, and the Tek4Real and Rezifi careers paths. These are candidate hosts, not a guarantee that every form works. Custom company domains and shadow DOM need future iteration. Embedded supported frames can run the script too.

## Update workflow

Edit `autofill.user.js`, increase `@version`, and publish to `main`. Keep the filename, `@name`, `@namespace` and `@downloadURL` stable. On the phone, use Violentmonkey's Check for updates, then reload the application. Automatic checks also work when enabled; GitHub may briefly cache the previous version. Installed code runs from Violentmonkey's local copy.

## Résumé upload experiment

On an enabled application page, open Violentmonkey → Save résumé for automatic uploads. A panel opens on the page. Choose the default William_Seipp_Resume.pdf from Drive if the device picker offers it, or download it from Drive and choose it from Downloads. The PDF is selected once and saved privately in Violentmonkey storage. It is never included in this repository. This is a local snapshot and does not sync subsequent Drive changes. Choose a new PDF through the same menu to replace it.

The script attaches that saved PDF when it finds exactly one empty upload input identified as a résumé or CV. It dispatches input/change events for the site to process. It skips existing files, cover letters, photos, references, incompatible file types and ambiguous uploads. A site may upload the file immediately upon attachment. Nothing clicks Submit. Review the site's attachment display before submitting.

Missing or invalid storage, unsupported browser APIs and attachment failures are isolated from ordinary form filling. The script attempts each input once to avoid loops if the site rejects or the user clears a file. Forget saved résumé deletes the saved copy, while attachments already present on other open pages remain. Reload other pages after forgetting to stop their in-memory copies being used.

PDFs up to 5 MB are supported. Larger files, generic upload widgets, drop zones without a file input, shadow DOM and site-specific upload APIs remain unverified or manual. The current menu has no way to verify the site's server accepted a file. This experiment checks assignment and events, not backend acceptance.

## Status and next step

Run `python3 check.py`, `python3 check_resume.py` and `node --check autofill.user.js`. Optionally run `python3 check_resume.py --pdf /private/path/resume.pdf` to check exact private PDF bytes. Firefox fixtures cover the default links, authorization selects, salary answers, excluded questions, existing answers, cleared fields, saved PDF import and attachment, delayed inputs, invalid storage, missing APIs and rejected uploads. A Workable-style fixture reproduces the inspected résumé, photo and reference input distinctions. Android, installed Violentmonkey storage and real-site backend acceptance remain unverified.

Required free-text salary expectation fields receive the approved response: “Open to compensation within the posted range, depending on responsibilities and the overall package.” Optional, numeric, hourly and minimum salary questions remain manual. Numeric input modes, patterns, short limits and comboboxes are excluded.

Education mapping is pending implementation. George Mason uses Some college, no degree. Bellingham Technical College uses Associate of Applied Science, Computer Networking. The user tentatively recalls 2014 completion. Do not autofill education dates until confirmed.

Email and phone remain handled by browser autofill. The script never writes these fields.

Next, publish 0.4.0 when authorized, then test one-time PDF saving and a live attachment on Android without submitting. The selected Drive PDF was downloaded privately and matched the local test PDF byte for byte. The voice review also settled professional software years, availability, Seattle relocation, travel, referral source and demographic preferences. These are not yet implemented, along with education and custom authorization controls. Private review notes live outside this repository in ~/.local/share/job-application-autofill/reviewed-profile.json. Demographic preferences must remain outside the public repository.
