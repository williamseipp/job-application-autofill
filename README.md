# Job application autofill

[Install in Violentmonkey](https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js)

First phone test: open the install link in Firefox and confirm Install. If Firefox displays source instead, copy the link into Violentmonkey's dashboard → + → Install from URL. Reload an application page after installation.

Version 0.3.0 fills William Seipp and the LinkedIn, GitHub and Lattice project links supplied in chat and verified against his résumé. Personal Website, Website and Project URL fields use https://latticeplatform.io/. GitHub fields use the GitHub profile. Portfolio and mixed link prompts remain manual. No setup menu is required. Saved link overrides from 0.2.0 take precedence. The optional Edit application links menu still supports overrides, with a blank value disabling that link.

Native select boxes with explicit U.S. work eligibility questions receive Yes. Explicit visa sponsorship questions receive No, based on William's statement of U.S. citizenship. Custom dropdowns, radio buttons, other countries, clearance, mixed questions and paragraph answers remain manual. Existing values and user edits are preserved. Nothing submits automatically. The public script contains these application defaults. Keep additional private details and credentials outside Git.

Enabled hosts: Greenhouse, Workable, Ashby, Lever, Workday (`myworkdayjobs.com`), SmartRecruiters, iCIMS Pinpoint, Gem, and the Tek4Real and Rezifi careers paths. These are candidate hosts, not a guarantee that every form works. Custom company domains and shadow DOM need future iteration. Embedded supported frames can run the script too.

## Update workflow

Edit `autofill.user.js`, increase `@version`, and publish to `main`. Keep the filename, `@name`, `@namespace` and `@downloadURL` stable. On the phone, use Violentmonkey's Check for updates, then reload the application. Automatic checks also work when enabled; GitHub may briefly cache the previous version. Installed code runs from Violentmonkey's local copy.

## Status and next step

Run `python3 check.py` and `node --check autofill.user.js`. Firefox fixtures cover the default links, authorization selects, excluded questions, existing answers and cleared fields. Mobile and real-site select behavior remain unverified.

Email and phone remain handled by browser autofill. The script never writes these fields.

Next, publish when authorized, then verify the updated fields on Android. Version 0.3.0 is committed locally pending publication. After publication, check updates on Android and review a live form without submitting.
