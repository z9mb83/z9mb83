[← Profile](README.md)

# Engineering notes

These illustrations use fictional inputs and counts. You can follow the workflows here without signing in.

## Outreach

![Sample outreach dashboard with 30 queued, 24 sent and 6 replies](assets/outreach.svg)

Imagine a team preparing a batch of 30 WhatsApp messages. Staff choose a brand, upload the contacts and select an approved template. The system checks duplicates, consent, opt-outs and the daily limit. A queued contact may be skipped, so the team needs separate counts for queued and sent messages.

```mermaid
flowchart TD
    A[Staff dashboard] --> B[Apps Script API]
    B --> C{Contact eligible?}
    C -->|No| D[Skip and record reason]
    C -->|Yes| E[Channel queue]
    E --> F[Email via Cloud Run]
    E --> G[WhatsApp Cloud API]
    E --> H[SMS via Telinfy]
    G --> I[Shared inbox]
    F --> I
```

A WhatsApp STOP reply blocks the number for future outreach. Keeping that check in the sending path also covers lists uploaded before the opt-out.

[Read the system design](https://github.com/z9mb83/outreach-control-centre-showcase#engineering-notes)

## Tickets

![A 30-minute task with 18 minutes left and review pending](assets/tracker.svg)

1. A task manager proposes a 30-minute homepage review. The admin receives an email with a signed link.
2. Opening the link displays a confirmation page. This extra step prevents an automated email scanner from approving a task.
3. After approval, the employee starts the timer, adds the work link and marks the ticket done.
4. The reviewer accepts the result or reopens the same ticket with a note. The employee receives the feedback by email.

[Review the approval flow](https://github.com/z9mb83/task-tracker-showcase#how-it-works)

## Lanes

![Conceptual comparison of raw road markings and fitted lane curves](assets/lanes.svg)

A frame enters a U-Net with a ResNet-18 encoder. The network predicts which pixels belong to lane markings. Polynomial fitting turns the scattered predictions into curves that can be overlaid on the video. Inspecting both the mask and the final overlay helps distinguish a missed marking from a poor curve fit.

[Run inference](https://github.com/z9mb83/Lane-Detection#inference)

## Screenplay

![Illustrative story prompt and a formatted scene set on Mars](assets/screenplay.svg)

A plot summary supplies the event. The screenplay needs a scene heading, visible action, character cues and dialogue. GODFATHER uses QLoRA to adapt Llama 3.1 8B to that format. The illustration is a hand-written example of the intended structure.

[See the repository example](https://github.com/z9mb83/GODFATHER#-example-output)
