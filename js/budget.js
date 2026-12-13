/* Project budget worksheet: calculate each job separately from Gantt phases. */
(function () {
  'use strict';

  const form = document.getElementById('budgetForm');
  if (!form) return;
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency', currency: 'PHP', minimumFractionDigits: 2
  });

  function updateBudget() {
    let grandTotal = 0;
    let hasIncompleteRows = false;
    form.querySelectorAll('.budget-category').forEach((category, index) => {
      let subtotal = 0;
      const hrRows = category.querySelectorAll('tr[data-role-phase]');
      if (hrRows.length) {
        hrRows.forEach((row) => {
          const days = Number(row.dataset.days || row.dataset.fallbackDays || 0);
          const monthly = Number(row.dataset.monthly || 0);
          const daily = monthly * 12 / 260;
          const total = Math.round(daily * days * 100) / 100;
          row.querySelector('[data-days-out]').textContent = days;
          row.querySelector('[data-daily-rate]').textContent = money.format(daily);
          row.querySelector('[data-total]').textContent = money.format(total);
          subtotal += total;
        });
      } else {
        category.querySelectorAll('tbody tr').forEach((row) => {
          const qtyInput = row.querySelector('[data-qty]');
          const costInput = row.querySelector('[data-cost]');
          const qty = row.dataset.qty !== undefined
            ? Number(row.dataset.qty)
            : qtyInput && qtyInput.value.trim() !== '' ? Number(qtyInput.value) : null;
          const cost = row.dataset.cost !== undefined
            ? Number(row.dataset.cost)
            : costInput && costInput.value.trim() !== '' ? Number(costInput.value) : null;
          const totalCell = row.querySelector('[data-total]');
          const hasDetails = Array.from(row.querySelectorAll('input[type="text"]')).some((input) => input.value.trim());
          if (qty !== null && cost !== null && Number.isFinite(qty) && Number.isFinite(cost)) {
            const total = Math.round(qty * cost * 100) / 100;
            subtotal += total;
            totalCell.textContent = money.format(total);
          } else {
            totalCell.textContent = '—';
            if (hasDetails || qty !== null || cost !== null) hasIncompleteRows = true;
          }
        });
      }
      grandTotal += subtotal;
      category.querySelector('[data-subtotal]').textContent = money.format(subtotal);
      const summaryTotal = document.querySelector('[data-category-total="' + index + '"]');
      if (summaryTotal) summaryTotal.textContent = money.format(subtotal);
    });
    document.getElementById('grandTotal').textContent = money.format(grandTotal);
    document.getElementById('budgetStatus').textContent = hasIncompleteRows
      ? 'One or more project costs are missing; check the listed estimate assumptions and price sources.'
      : 'Total includes the Gantt-based labor estimate and the prefilled project resource estimates. Verify current supplier prices and free-tier limits before purchase.';
  }

  function applyGanttData(ganttDocument) {
    const phaseWeeks = new Map();
    ganttDocument.querySelectorAll('.gantt-row').forEach((taskRow) => {
      const bar = taskRow.querySelector('.g-bar');
      const title = taskRow.querySelector('.t-name')?.textContent.trim().replace(/^\d+\.\s*/, '');
      if (!bar || !title) return;
      const span = Number(bar.getAttribute('style')?.match(/--span\s*:\s*([\d.]+)/)?.[1] || 0);
      const start = Number(bar.dataset.start);
      if (span && start) phaseWeeks.set(title, Array.from({ length: span }, (_, i) => start + i));
    });

    const rolesByEmployee = new Map();
    form.querySelectorAll('tr[data-role-phase]').forEach((row) => {
      if (!rolesByEmployee.has(row.dataset.employee)) rolesByEmployee.set(row.dataset.employee, []);
      rolesByEmployee.get(row.dataset.employee).push(row);
    });
    rolesByEmployee.forEach((roles) => {
      const rolesByWeek = new Map();
      roles.forEach((row) => {
        row._phaseWeeks = phaseWeeks.get(row.dataset.rolePhase) || [];
        row._calculatedDays = 0;
        row._phaseWeeks.forEach((week) => {
          if (!rolesByWeek.has(week)) rolesByWeek.set(week, []);
          rolesByWeek.get(week).push(row);
        });
      });
      rolesByWeek.forEach((activeRoles) => {
        const daysPerRole = 5 / activeRoles.length;
        activeRoles.forEach((row) => { row._calculatedDays += daysPerRole; });
      });
      roles.forEach((row) => { row.dataset.days = String(row._calculatedDays); });
    });
    updateBudget();
  }

  form.addEventListener('input', updateBudget);
  form.querySelectorAll('[data-add-row]').forEach((button) => {
    button.addEventListener('click', () => {
      const body = button.previousElementSibling.querySelector('tbody');
      const row = body.rows[0].cloneNode(true);
      row.querySelectorAll('input').forEach((input) => { input.value = ''; });
      row.querySelector('[data-total]').textContent = '—';
      body.appendChild(row);
      row.querySelector('input')?.focus();
      updateBudget();
    });
  });

  form.querySelectorAll('tr[data-role-phase]').forEach((row) => {
    row.dataset.days = row.dataset.fallbackDays;
  });
  updateBudget();
  fetch('gantt-chart.html')
    .then((response) => {
      if (!response.ok) throw new Error('Gantt chart could not be loaded');
      return response.text();
    })
    .then((html) => applyGanttData(new DOMParser().parseFromString(html, 'text/html')))
    .catch(() => {
      const status = document.getElementById('budgetStatus');
      if (status) status.textContent = 'Showing the saved Gantt-based role days for this local preview.';
    });
})();
