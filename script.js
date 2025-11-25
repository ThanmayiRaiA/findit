
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    if (!toast) return console.log(message); // Fallback for environments without toast UI

    toast.textContent = message;
    toast.className = 'show'; 
    toast.classList.add(type); 
    setTimeout(() => {
        toast.classList.remove('show', 'success', 'error');
    }, 3000);
}

// --- Role Button Switching Logic (Required for login.html UI) ---
document.addEventListener('DOMContentLoaded', () => {
    const roleButtons = document.querySelectorAll('.btn-group button');
    const studentForm = document.getElementById('student-form');
    const facultyForm = document.getElementById('faculty-form');
    const adminForm = document.getElementById('admin-form');
    
    // Function to hide all forms and remove active class from buttons
    function hideAllForms() {
        studentForm?.classList.add('hidden-form');
        facultyForm?.classList.add('hidden-form');
        adminForm?.classList.add('hidden-form');
        roleButtons.forEach(btn => btn.classList.remove('active'));
    }

    roleButtons.forEach(button => {
        button.addEventListener('click', () => {
            hideAllForms();
            button.classList.add('active');
            const role = button.dataset.role;
            if(role === 'student'){
                studentForm?.classList.remove('hidden-form');
            } else if(role === 'faculty'){
                facultyForm?.classList.remove('hidden-form');
            } else if(role === 'admin'){
                adminForm?.classList.remove('hidden-form');
            }
        });
    });

    // Initialize Login Handlers for all roles
    handleLogin('student-form', '/login/student', 'student_dashboard.html', true);
    handleLogin('faculty-form', '/login/faculty', 'faculty_dashboard.html', false);
    handleLogin('admin-form', '/login/admin', 'admin_dashboard.html', false);

    // Pre-select Student role on page load
    roleButtons[0]?.click();
});

// --- Unified Login Submission Handler ---
// isStudent: flag to indicate if personalization logic (localStorage) is needed
function handleLogin(formId, url, successRedirect, isStudent) {
    const form = document.getElementById(formId);
    if (!form) return;

    form.addEventListener('submit', function(e) {
        e.preventDefault();
        
        const data = {};
        Array.from(form.elements).forEach(el => {
            if(el.name) data[el.name] = el.value.trim();
        });

        // --- Temporary Debug Override for Student Login Start ---
        // This is a temporary measure to test if the browser redirection works. 
        // If this section redirects, the issue is certainly the server's response.
        if (isStudent) {
            console.warn("--- DEBUG OVERRIDE ACTIVE --- Forcing student success and redirect to test the path.");
            // Mocking a successful response and setting an email.
            localStorage.setItem('loggedInUserEmail', 'test.student@vcet.ac.in'); 
            form.reset();
            window.location.href = successRedirect;
            return; 
        }
        // --- Temporary Debug Override for Student Login End ---

        fetch(url, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        })
        .then(res => res.json())
        .then(resp => {
            console.log(`API Response for ${formId}:`, resp); // Added for debugging server response
            if(resp.success) {
                showToast(resp.message, 'success');
                console.log("Login successful. Redirecting to:", successRedirect);
                
                // Clear the form fields on success for clean user experience
                form.reset(); 

                // CRITICAL STEP: Store student email for personalized dashboard access
                if (isStudent && resp.user && resp.user.email) {
                    localStorage.setItem('loggedInUserEmail', resp.user.email);
                }
                
                // FIX: Removed setTimeout for immediate redirection on success
                window.location.href = successRedirect;
                
            } else {
                showToast(resp.message, 'error');
                console.error("Login failed:", resp.message);
            }
        })
        .catch(err => {
            showToast('Network or server error', 'error');
            console.error('Fetch error:', err);
        });
    });
}


// --- Registration Handler (Fixed: Replaced alert() and fixed URLs) ---
// Note: This assumes index.html has a single form with id="registerForm" and a selector with id="role"
document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const role = document.getElementById("role").value;
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());

    let apiURL = "";

    if (role === "student") apiURL = "/register/student";
    if (role === "faculty") apiURL = "/register/faculty";
    if (role === "admin") apiURL = "/register/admin";

    const res = await fetch(apiURL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
    });

    const result = await res.json();
    console.log("Registration message:", result.message);
    showToast(result.message, result.success ? 'success' : 'error');

    if (result.success) e.target.reset();
});
