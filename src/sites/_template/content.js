/**
 * Template for New Site Extension
 * Copy this file to create a new site extension
 * 
 * Usage:
 * 1. Copy this file to: src/sites/{site-name}/content.js
 * 2. Update the site-specific logic
 * 3. Add the site to manifest.json content_scripts
 */

(function () {
  function initSiteExtension() {
    // Site-specific configuration
    const siteConfig = {
      apiEndpoint: "https://purchase.datawise.pk/api/purchase-data",
      loginEndpoint: "https://purchase.datawise.pk/api/login",
      currentUrl: window.location.href
    };

    // === Helper Functions ===
    // Add your site-specific helper functions here

    // === Login Function ===
    function handleLogin(username, password) {
      if (!username || !password) {
        alert("Please enter both username and password");
        return;
      }

      $.ajax({
        type: "POST",
        url: siteConfig.loginEndpoint,
        timeout: 15000,
        data: {
          username: username,
          password: password
        },
        success: (res) => {
          console.log("Login successful:", res);
          if (res.token) {
            localStorage.setItem("auth_token", res.token);
          }
          if (res.access_token) {
            localStorage.setItem("auth_token", res.access_token);
          }
          const userUsername = res.username || res.user?.user_id || $("#login_username").val().trim();
          if (userUsername) {
            localStorage.setItem("auth_username", userUsername);
          }
          const displayName = userUsername || "User";
          $("#login_status").text("✓ " + displayName).css("color", "green");
          $("#login_form").hide();
          $("#logout_btn").show();
          // Show your site-specific buttons/features here
          alert("Login successful!");
        },
        error: (xhr) => {
          console.error("Login Error:", xhr);
          let errorMsg = "Login failed. Please check your credentials.";
          
          if (xhr.responseJSON?.errors) {
            const errors = xhr.responseJSON.errors;
            if (Array.isArray(errors) && errors.length > 0) {
              errorMsg = errors[0].message || errors[0].code || errorMsg;
            } else if (typeof errors === 'object') {
              const firstError = Object.values(errors)[0];
              if (Array.isArray(firstError) && firstError.length > 0) {
                errorMsg = firstError[0];
              }
            }
          } else if (xhr.responseJSON?.message) {
            errorMsg = xhr.responseJSON.message;
          }
          
          $("#login_status").text("✗ Login failed").css("color", "red");
          alert(errorMsg);
        }
      });
    }

    // === Logout Function ===
    function handleLogout() {
      localStorage.removeItem("auth_token");
      localStorage.removeItem("auth_username");
      $("#login_status").text("Not logged in").css("color", "gray");
      $("#login_form").show();
      $("#logout_btn").hide();
      // Hide your site-specific buttons/features here
      $("#login_username").val("");
      $("#login_password").val("");
    }

    // === Initialize UI ===
    // Add your site-specific UI initialization here
    // Example: Create login panel, buttons, etc.

    // === Main Logic ===
    // Add your site-specific main logic here
    // Example: Parse DOM, make API calls, etc.

    // Initialize when DOM is ready
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initSiteExtension);
    } else {
      initSiteExtension();
    }
  }

  // Use jQuery ready if available, otherwise use vanilla JS
  if (typeof $ !== 'undefined') {
    $(document).ready(initSiteExtension);
  } else {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initSiteExtension);
    } else {
      initSiteExtension();
    }
  }
})();
