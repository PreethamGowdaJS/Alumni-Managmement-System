// SHOW PAGES
function showPage(pageName) {

    document.querySelectorAll('.page').forEach(page => {
        page.style.display = 'none';
    });

    document.getElementById('dashboard-content').style.display = 'none';

    if (pageName === 'dashboard') {
        document.getElementById('dashboard-content').style.display = 'block';
    } else {
        document.getElementById(pageName).style.display = 'block';
    }

    document.querySelectorAll('.sidebar nav a').forEach(link => {
        link.classList.remove('active');

        if (link.getAttribute('onclick').includes(pageName)) {
            link.classList.add('active');
        }
    });
}

// DELETE ROW
function deleteRow(button) {
    button.closest('tr').remove();
}

// SEARCH ALUMNI
function searchAlumni() {
    let input = document.getElementById('searchAlumni').value.toLowerCase();
    let rows = document.querySelectorAll('#alumniTable tr');

    rows.forEach(row => {
        row.style.display = row.innerText.toLowerCase().includes(input) ? '' : 'none';
    });
}

// ADD ALUMNI
function addAlumni() {
    let name = prompt("Enter Alumni Name:");
    if (!name) return;

    let department = prompt("Enter Department:");
    if (!department) return;

    let year = prompt("Enter Graduation Year:");
    if (!year) return;

    let email = prompt("Enter Email:");
    if (!email) return;

    let table = document.getElementById("alumniTable");
    let row = table.insertRow();

    row.innerHTML = `
        <td>${name}</td>
        <td>${department}</td>
        <td>${year}</td>
        <td>${email}</td>
        <td><button onclick="deleteRow(this)">Delete</button></td>
    `;

    alert("Alumni added successfully!");
}

// SEARCH STUDENTS
function searchStudents() {
    let input = document.getElementById('searchStudents').value.toLowerCase();
    let rows = document.querySelectorAll('#studentsTable tr');

    rows.forEach(row => {
        row.style.display = row.innerText.toLowerCase().includes(input) ? '' : 'none';
    });
}

// ADD STUDENT
function addStudent() {
    let name = prompt("Enter Student Name:");
    if (!name) return;

    let srn = prompt("Enter Student SRN:");
    if (!srn) return;

    let department = prompt("Enter Department:");
    if (!department) return;

    let email = prompt("Enter Email:");
    if (!email) return;

    let table = document.getElementById("studentsTable");
    let row = table.insertRow();

    row.innerHTML = `
        <td>${name}</td>
        <td>${srn}</td>
        <td>${department}</td>
        <td>${email}</td>
        <td><button onclick="deleteRow(this)">Delete</button></td>
    `;

    alert("Student added successfully!");
}

// SEARCH EVENTS
function searchEvents() {
    let input = document.getElementById('searchEvents').value.toLowerCase();
    let rows = document.querySelectorAll('#eventsTable tr');

    rows.forEach(row => {
        row.style.display = row.innerText.toLowerCase().includes(input) ? '' : 'none';
    });
}

// ADD EVENT
function addEvent() {
    let name = prompt("Enter Event Name:");
    if (!name) return;

    let date = prompt("Enter Event Date:");
    if (!date) return;

    let venue = prompt("Enter Event Venue:");
    if (!venue) return;

    let table = document.getElementById("eventsTable");
    let row = table.insertRow();

    row.innerHTML = `
        <td>${name}</td>
        <td>${date}</td>
        <td>${venue}</td>
        <td><button onclick="deleteRow(this)">Delete</button></td>
    `;

    alert("Event added successfully!");
}