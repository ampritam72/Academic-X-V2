/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useAcademicCalendar } from '../../context/CalendarContext';
import { AddEventTypeSheet } from './AddEventTypeSheet';
import { EventFormModal } from './EventFormModal';
import { EventDetailSheet } from './EventDetailSheet';

export function CalendarModalsHost() {
  const {
    selectedDate,
    isTypeSheetOpen,
    closeAddTypeSheet,
    formModalState,
    openEventForm,
    closeEventForm,
    detailEvent,
    closeEventDetail,
    courseSuggestions,
    canPublishSectionSchedule,
    createEvent,
    updateEvent,
    deleteEvent,
    rescheduleEvent,
    toggleEventCompletion,
    updateEventReminder,
  } = useAcademicCalendar();

  return (
    <>
      <AddEventTypeSheet
        isOpen={isTypeSheetOpen}
        targetDate={selectedDate}
        onClose={closeAddTypeSheet}
        onSelectType={(type) => openEventForm(type, selectedDate, null)}
      />

      <EventFormModal
        isOpen={formModalState.isOpen}
        type={formModalState.type}
        initialDate={formModalState.initialDate}
        editingEvent={formModalState.editingEvent}
        courseSuggestions={courseSuggestions}
        canPublishSectionSchedule={canPublishSectionSchedule}
        onClose={closeEventForm}
        onSubmit={async (input, editing) => {
          if (editing) {
            await updateEvent(editing, input);
          } else {
            await createEvent(input);
          }
        }}
      />

      <EventDetailSheet
        event={detailEvent}
        onClose={closeEventDetail}
        onEdit={(evt) => openEventForm(evt.type, evt.date, evt)}
        onDelete={deleteEvent}
        onReschedule={rescheduleEvent}
        onToggleComplete={toggleEventCompletion}
        onUpdateReminder={updateEventReminder}
      />
    </>
  );
}
