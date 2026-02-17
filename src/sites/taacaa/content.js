/**
 * TAA CAA Site Extension
 * Content script for taacaa.jp
 */

(function () {
  function initTaacaaBidExtension() {
    const detail_page_jpn =
      "https://taacaa.jp/app/preinspection/carDetail.view";
    const detail_page_en =
      "https://taacaa.jp/app/en/preinspection/carDetail.view";
    const show_bid = "https://purchase.datawise.pk/api/purchase-data";
    const login_endpoint = "https://purchase.datawise.pk/api/login";
    const currentUrl = window.location.href;

    var site_lang = currentUrl.includes("/en/") ? "en" : "jpn";

    // === Helper Functions ===
    const cleanString = (input) => input.replace(/[^a-zA-Z0-9-]/g, "");
    const getFirstName = (name) => name.split("_")[0];
    const formatDate = (raw) =>
      raw.replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3");
    const makeUniqueId = (lot, date, model) =>
      `${String(lot).trim().replace(/^0+/, "")}_${String(date)
        .trim()
        .replace(/-/g, "")}_${model}`;
    const getBidColor = (successBid, bidPrice) =>
      bidPrice + bidPrice * 0.1 < successBid / 10 ? "red" : "black";

    // === Store bid data for modal display ===
    var bidDataStore = {};

    // === Initialize modal structure ===
    function initModal() {
      if ($('#tc-bid-modal').length === 0) {
        var modalHTML = `
          <div id="tc-bid-modal" class="tc-bid-modal">
            <div class="tc-bid-modal-content">
              <div class="tc-bid-modal-header">
                <div class="tc-bid-modal-title">Bid Information</div>
                <span class="tc-bid-modal-close">&times;</span>
              </div>
              <div class="bid-header tc-bid-modal-body" id="tc-bid-modal-body" style="width: 260px; margin: 0 auto;">
                
              </div>
            </div>
          </div>
        `;
        $('body').append(modalHTML);
        
        // Close modal handlers
        $('.tc-bid-modal-close').on('click', function() {
          var modalContent = $('.tc-bid-modal-content');
          var scrollNamespace = modalContent.data('scroll-namespace');
          if (scrollNamespace) {
            $(window).off('scroll.' + scrollNamespace);
          }
          $('#tc-bid-modal').hide();
        });
      }
    }

    // === Function to show modal with bid data ===
    function showBidModal(bidData, title, bidValue, buttonElement) {
      console.log('showBidModal called', bidData, buttonElement);
      initModal();
      var modalBody = $('#tc-bid-modal-body');
      modalBody.empty();
      
      if (title) {
        $('.tc-bid-modal-title').text(title);
      }
      
      if (!bidData || bidData.length === 0) {
        modalBody.html('<p>No bid data available.</p>');
      } else {
        var html = '';
        bidData.forEach(function(record) {
          const show = `${record.user.user_id}(${record.country.hr_name})`;
          const color = getBidColor(
            bidValue || 0,
            record.rate
          );
          html += getUserData(
            record.wholeBid,
            show,
            record.country.css_class,
            record.rate,
            record.user.user_id,
            record.country.country_code,
            record.expense,
            record.remark ?? "",
            color,
            "",
            "",
            false
          );
        });
        modalBody.html(html);
      }
      
      // Position modal to the right of the button
      if (buttonElement) {
        var $button = $(buttonElement);
        console.log('Button element:', $button.length, $button);
        if ($button.length > 0) {
          var modalContent = $('.tc-bid-modal-content');
          
          // Store button reference for scroll updates
          modalContent.data('button-element', buttonElement);
          
          // Function to update modal position - always below the button
          var updateModalPosition = function() {
            // Get fresh button position on every call
            var buttonOffset = $button.offset();
            if (!buttonOffset) {
              return; // Button not found, exit
            }
            
            var buttonWidth = $button.outerWidth();
            var buttonHeight = $button.outerHeight();
            var windowWidth = $(window).width();
            var windowHeight = $(window).height();
            var scrollTop = $(window).scrollTop();
            var scrollLeft = $(window).scrollLeft();
            var modalWidth = 295;
            var modalHeight = modalContent.outerHeight() || 400;
            
            // Calculate button position relative to viewport (accounting for scroll)
            var buttonTopRelative = buttonOffset.top - scrollTop;
            var buttonLeftRelative = buttonOffset.left - scrollLeft;
            
            // Position modal below the button - ALWAYS below, never above
            // Top position: button bottom + small gap (relative to viewport)
            var topPosition = buttonTopRelative + buttonHeight - 25;
            
            // Left position: align with button left edge (relative to viewport)
            var leftPosition = buttonLeftRelative + 23;
            
            // Ensure modal doesn't go off left edge
            if (leftPosition < 20) {
              leftPosition = 20;
            }
            
            // If modal would go completely off bottom, adjust slightly
            if (topPosition + modalHeight > windowHeight + 50) {
              var maxTop = windowHeight - modalHeight - 20;
              // But still try to stay near button if button is visible
              if (buttonTopRelative >= 0 && buttonTopRelative < windowHeight) {
                topPosition = Math.max(buttonTopRelative + buttonHeight + 5, maxTop);
              }
            }
            
            // Position modal below the button (using fixed positioning relative to viewport)
            modalContent.css({
              'top': topPosition + 'px',
              'left': leftPosition + 'px',
              'transform': 'none',
              'position': 'fixed',
              'z-index': '10001'
            });
          };
          
          // Initial positioning
          updateModalPosition();
          
          // Update position on scroll - always update, never hide
          var scrollTimeout;
          var scrollHandler = function() {
            if ($('#tc-bid-modal').is(':visible') && $button.length > 0) {
              // Clear any pending updates
              clearTimeout(scrollTimeout);
              
              // Update immediately for responsive feel
              updateModalPosition();
              
              // Also update after scroll ends for final positioning
              scrollTimeout = setTimeout(function() {
                updateModalPosition();
              }, 10);
            }
          };
          
          // Remove any existing scroll handler for this modal
          $(window).off('scroll.modal-' + Date.now());
          
          // Add scroll handler with unique namespace
          var scrollNamespace = 'modal-' + Date.now();
          $(window).on('scroll.' + scrollNamespace, scrollHandler);
          
          // Store namespace for cleanup
          modalContent.data('scroll-namespace', scrollNamespace);
          
          console.log('Modal positioned relative to button, will update on scroll');
        }
      }
      
      // Show modal
      var $modal = $('#tc-bid-modal');
      $modal.show().css('display', 'block');
      console.log('Modal display set to block, modal exists:', $modal.length, 'Modal visible:', $modal.is(':visible'));
    }

    // === Fancy Card Renderer ===
    const getUserData = (
      wholeBid,
      showName,
      hrName,
      bidPrice,
      userId,
      country,
      expense,
      remark,
      color,
      type = "",
      showOther = false
    ) => {
      const user = getFirstName(userId);

      var $bid_box = `
       <div style="display:flex; flex-direction:row;width:${showOther ? '230px' : '210px'};">
        <div style="background-color:#FFEA00; padding:3px; font-family:Arial; width:100%; box-sizing:border-box;">
          <div style="display:flex; align-items:center; justify-content:space-between; width:100%;">
            <div style="flex:0 0 35%; display:flex; align-items:center; overflow:hidden;">
              <span title="${showName}" class="flag ${hrName}" style="margin-right:2px; margin-top:-2px;"></span>
              <div title="${country}" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:15px; color:black;">${country}</div>
            </div>
            <div style="flex:0 0 30%; text-align:center; font-weight:bold;">(${wholeBid})</div>
            <div style="flex:0 0 35%; text-align:right; font-size:15px; color:black;" title="${userId}">${user}</div>
          </div>
          <div style="display:flex; gap:3px; justify-content:center; align-items:center;">
            <input title="${showName}" style="width:95px; font-weight:bold; padding:5px; height:30px; text-align:center; border-radius:3px; border:none; background-color:white; color:${color};" disabled value="${bidPrice}" />
            <input title="${showName}" style="width:95px; font-weight:bold; padding:5px; height:30px; text-align:center; border-radius:3px; border:none; background-color:white;" disabled value="${remark}" />`;

      if (type === "" && showOther) {
        $bid_box += `
            <button type="button" class="show_other_data" 
                  onclick="event.preventDefault();"
                  style="
                  width:25px;
                    margin-top:3px;
                    padding:0px 5px;
                    font-size:17px;
                    font-weight:bold;
                    height:25px;
                    border-radius:50%;
                    border:1px solid red;
                    background-color:red;
                    color:white;
                    cursor:pointer;
                    line-height:1;
                  " title="View Other Country Bids">+</button>`;
      }

      $bid_box += `
          </div>
          </div>
        `;
      $bid_box += `</div>`;
      return $bid_box;
    };

    // === Login Function ===
    function handleLogin(username, password) {
      if (!username || !password) {
        alert("Please enter both username and password");
        return;
      }

      $.ajax({
        type: "POST",
        url: login_endpoint,
        timeout: 15000,
        data: {
          username: username,
          password: password
        },
        success: (res) => {
          console.log("Login successful:", res);
          // Store authentication token if provided
          if (res.token) {
            localStorage.setItem("auth_token", res.token);
          }
          if (res.access_token) {
            localStorage.setItem("auth_token", res.access_token);
          }
          // Store username from response
          const userUsername = res.username || res.user?.user_id || $("#login_username").val().trim();
          if (userUsername) {
            localStorage.setItem("auth_username", userUsername);
          }
          // Update login status with username
          const displayName = userUsername || "User";
          $("#login_status").text("✓ " + displayName).css("color", "green");
          $("#login_form").hide();
          $("#logout_btn").show();
          $("#load_bid_uss").show(); // Show the "Show Bid" button after login
          alert("Login successful!");
        },
        error: (xhr) => {
          console.error("Login Error:", xhr);
          let errorMsg = "Login failed. Please check your credentials.";
          
          // Handle Laravel validation error format
          if (xhr.responseJSON?.errors) {
            const errors = xhr.responseJSON.errors;
            if (Array.isArray(errors) && errors.length > 0) {
              errorMsg = errors[0].message || errors[0].code || errorMsg;
            } else if (typeof errors === 'object') {
              // Handle object format errors
              const firstError = Object.values(errors)[0];
              if (Array.isArray(firstError) && firstError.length > 0) {
                errorMsg = firstError[0];
              }
            }
          } else if (xhr.responseJSON?.message) {
            errorMsg = xhr.responseJSON.message;
          } else if (xhr.responseText) {
            errorMsg = xhr.responseText;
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
      $("#load_bid_uss").hide(); // Hide the "Show Bid" button on logout
      $("#login_username").val("");
      $("#login_password").val("");
      // Clear any displayed bid data
      $(".append_bids").remove();
    }

    // === Floating Button ===
    if (currentUrl.includes("/BidList")) {
      const html = `<div id="modal_selection_div_id"
        style="right:15px;top:10px;width:180px;position:fixed;font-family:Gotham,Helvetica,Arial,sans-serif;
        border-radius:10px;padding:15px;background-color:#FFEA00;z-index:10000">
        <div id="login_form">
          <div style="margin-bottom:10px;">
            <input type="text" id="login_username" placeholder="Username" 
              style="width:100%;padding:5px;margin-bottom:5px;border-radius:5px;border:1px solid #ccc;box-sizing:border-box;" />
            <input type="password" id="login_password" placeholder="Password" 
              style="width:100%;padding:5px;margin-bottom:5px;border-radius:5px;border:1px solid #ccc;box-sizing:border-box;" />
            <button id="login_submit" style="padding:5px 12px;width:100%;border-radius:5px;border:none;background-color:#4CAF50;color:white;cursor:pointer;">Login</button>
          </div>
        </div>
        <div id="login_status" style="font-size:12px;margin-bottom:10px;text-align:center;color:gray;">Not logged in</div>
        <button id="logout_btn" style="padding:3px 12px;width:100%;margin-bottom:10px;border-radius:5px;border:none;background-color:#f44336;color:white;cursor:pointer;display:none;">Logout</button>
        <button id="load_bid_uss" style="padding:3px 12px;width:100%;display:none;">Show Bid</button></div>`;
      $(html).insertAfter("#subnavi_shadow");
      setTimeout(() => $("#modal_selection_div_id").draggable(), 1000);
      
      // Check if already logged in
      if (localStorage.getItem("auth_token")) {
        const storedUsername = localStorage.getItem("auth_username");
        const displayName = storedUsername ? "✓ " + storedUsername : "✓ Logged in";
        $("#login_status").text(displayName).css("color", "green");
        $("#login_form").hide();
        $("#logout_btn").show();
        $("#load_bid_uss").show();
      }
      
      // Login form submit handler
      $(document).on("click", "#login_submit", function() {
        const username = $("#login_username").val().trim();
        const password = $("#login_password").val();
        handleLogin(username, password);
      });
      
      // Login form enter key handler
      $(document).on("keypress", "#login_username, #login_password", function(e) {
        if (e.which === 13) {
          const username = $("#login_username").val().trim();
          const password = $("#login_password").val();
          handleLogin(username, password);
        }
      });
      
      // Logout handler
      $(document).on("click", "#logout_btn", function() {
        handleLogout();
      });
    }

    // === Determine Table Layout ===
    let pageLayout = "";
    $("table.favmove tbody tr").each(function () {
      if ($(this).attr("align") === "center") pageLayout = "without_pic";
      else {
        pageLayout = "withpic";
        return false;
      }
    });

    // === Parse Chassis Helper ===
    function parseChassis(td) {
      const text = td.html() || "";
      const fonts = td.find("font");
      if (fonts.length >= 2) {
        const f1 = $(fonts[0]).text().trim();
        const f2 = $(fonts[1]).text().trim();
        return {
          modal: cleanString(f1),
          chassis: cleanString(`${f1}-${f2}`),
          number: cleanString(f2),
        };
      }
      const parts = text.split(/<br\s*\/?>/i).map((p) => p.trim());
      if (parts.length >= 2) {
        return {
          modal: cleanString(parts[0]),
          chassis: cleanString(`${parts[0]}-${parts[1]}`),
          number: cleanString(parts[1]),
        };
      }
      const t = td.text().trim();
      return {
        modal: cleanString(t),
        chassis: cleanString(t),
        number: cleanString(t),
      };
    }

    // === Debounce to Prevent Multiple Calls ===
    let ajaxTimer = null;
    function debounceAjaxRun() {
      clearTimeout(ajaxTimer);
      ajaxTimer = setTimeout(() => runAjaxLoad(), 400);
    }

    // === Core AJAX Loader ===
    function runAjaxLoad() {
      $(".append_bids").remove();
      const cars = [];
      const date = formatDate($("#week").val());
      const rows = $("table.favmove tbody tr[align='center']").toArray();
      if (!rows.length) return;

      for (let i = 0; i < rows.length; i++) {
        if (
          (pageLayout === "withpic" && i < 2) ||
          (pageLayout === "without_pic" && i < 1)
        )
          continue;
        const $tr = $(rows[i]);
        const lot_no =
          pageLayout === "withpic"
            ? $tr.next().next().find("td").eq(1).find("a").text().trim()
            : $tr.find("td").eq(1).text().trim();

        const auction_company =
          pageLayout === "withpic"
            ? $tr.next().next().find("td").eq(0).html().split("<br>")[1]?.trim()
            : $tr.find("td").eq(0).find("a").html().split("<br>")[1]?.trim();

        console.log(auction_company);
        const td =
          pageLayout === "withpic"
            ? $tr.next().next().find("td").eq(4)
            : $tr.find("td").eq(5);
        const { modal, chassis, number } = parseChassis(td);

        const divId = makeUniqueId(lot_no, date, modal);
        const div = `<div class='append_bids bid-header' id='${divId}' style='width:240px;margin:0 auto;'></div>`;
        const targetCell =
          pageLayout === "withpic"
            ? $tr.next().next().find("td").eq(10)
            : $tr.find("td").eq(11);
        targetCell.prepend(div);
        cars.push({
          date,
          lot_no,
          chassis,
          chassis_number: number,
          chassis_modal: modal,
          auction_company: auction_company,
        });
      }

      if (cars.length > 200) cars.splice(200);

      // Get auth token from localStorage
      const authToken = localStorage.getItem("auth_token");
      
      // Check if user is authenticated
      if (!authToken) {
        alert("Please login first to view bid data.");
        return;
      }

      $.ajax({
        type: "POST",
        url: show_bid,
        timeout: 15000,
        headers: {
          'Authorization': 'Bearer ' + authToken
        },
        data: {
          action: "tcc_wp_overall_bid",
          language: site_lang,
          data: JSON.stringify(cars),
        },
        success: (res) => {
          const othersByKey = {};
          const othersArray = Array.isArray(res.other) 
            ? res.other 
            : (res.other && typeof res.other === 'object' ? Object.values(res.other) : []);
          othersArray.forEach((other) => {
            const key = makeUniqueId(other.lot_no, date, other.chassis_code);
            if (!othersByKey[key]) othersByKey[key] = [];
            othersByKey[key].push(other);
          });

          if (!res?.data?.length) return;
          for (const record of res.data) {
            var id = makeUniqueId(record.lot_no, date, record.chassis_code);
            const color = getBidColor(
              parseInt($(".red").first().text().replace(/,/g, "")) || 0,
              record.rate
            );
            const show = `${record.user.user_id}(${record.country.hr_name})`;
            const others = othersByKey[id] || [];
            
            // Store bid data for modal
            bidDataStore[id] = {
              matchedItems: [record],
              otherBid: others,
              bidValue: parseInt($(".red").first().text().replace(/,/g, "")) || 0,
              lot_no: record.lot_no,
              date: date,
              chassis_code: record.chassis_code
            };
            
            const html = getUserData(
              record.wholeBid,
              show,
              record.country.css_class,
              record.rate,
              record.user.user_id,
              record.country.country_code,
              record.expense,
              record.remark ?? "",
              color,
              "",
              others.length == 0 ? false : true
            );
            $(`#${id}`).append(html);

            // Create otherbid div if there are other bids
            if (others.length > 0) {
              var otherHtml = others
                .map((o) => {
                  const otherShow = `${o.user.user_id}(${o.country.hr_name})`;
                  const otherColor = getBidColor(
                    parseInt($(".red").first().text().replace(/,/g, "")) || 0,
                    o.rate
                  );
                  return getUserData(
                    o.wholeBid,
                    otherShow,
                    o.country.css_class,
                    o.rate,
                    o.user.user_id,
                    o.country.country_code,
                    o.expense,
                    o.remark ?? "",
                    otherColor,
                    "",
                    "other",
                    false
                  );
                })
                .join("");

              var other_id = id + "_other";
              $(`#${id}`)
                .closest("tr")
                .next("tr")
                .find("td")
                .append(
                  `<div class="bid-header" id="${other_id}" style="width:210px;float:right;margin-right:32px;display:none">${otherHtml}</div>`
                );
            }
          }
        },
        error: (xhr) => {
          console.error("AJAX Error:", xhr);
          if (xhr.status === 401) {
            alert("Session expired. Please login again.");
            handleLogout();
          } else if (xhr.status === 403) {
            alert("Access denied. Please check your permissions.");
          } else {
            alert("Failed to load bid data. Please try again.");
          }
        },
      });
    }

    // Flag to prevent immediate closing
    var isOpeningModal = false;

    // Click handler for show_other_data button - only prevent default, allow other operations
    $(document).on("click", ".show_other_data", function (e) {
      e.preventDefault();
      
      // Mark that we're opening our modal
      isOpeningModal = true;
      
      const mainDiv = $(this).closest("[id]"); // div with unique id inside TD
      var id = mainDiv.attr("id");
      console.log('Opening other bids modal for:', id);
      
      let bidData = bidDataStore[id];
      console.log('bidData', bidData);
      
      if (bidData && bidData.otherBid && bidData.otherBid.length > 0) {
        let title = 'Other Bids';
        if (bidData.lot_no) {
          title = `Other Bids - Lot: ${bidData.lot_no}`;
        }
        
        // Show modal
        showBidModal(bidData.otherBid, title, bidData.bidValue, e.target);
        
        // Reset flag after a short delay
        setTimeout(function() {
          isOpeningModal = false;
        }, 200);
      } else {
        alert('No other bid data available.');
        isOpeningModal = false;
      }
    });

    // Close modal when clicking outside (but not on the button)
    $(document).on('click', function(e) {
      // Don't close if we're opening the modal or clicking on modal content or the toggle button
      if (isOpeningModal) {
        return false;
      }
      
      var $target = $(e.target);
      var isModalContent = $target.closest('.tc-bid-modal-content').length > 0;
      var isToggleButton = $target.hasClass('show_other_data') || $target.closest('.show_other_data').length > 0;
      var isOurModalVisible = $('#tc-bid-modal').is(':visible');
      
      // If our modal is visible, prevent other click handlers from executing
      if (isOurModalVisible && !isModalContent && !isToggleButton) {
        // Close our modal
        var modalContent = $('.tc-bid-modal-content');
        var scrollNamespace = modalContent.data('scroll-namespace');
        if (scrollNamespace) {
          $(window).off('scroll.' + scrollNamespace);
        }
        $('#tc-bid-modal').hide();
      } else if (!isModalContent && !isToggleButton && !isOurModalVisible) {
        // Only close if modal is not visible and not clicking on our elements
        var modalContent = $('.tc-bid-modal-content');
        var scrollNamespace = modalContent.data('scroll-namespace');
        if (scrollNamespace) {
          $(window).off('scroll.' + scrollNamespace);
        }
        $('#tc-bid-modal').hide();
      }
    });

    // === Event Bindings ===
    $("body").on("click", "#load_bid_uss", debounceAjaxRun);
    $("body").on(
      "click",
      'a[href*="changePage"],a[href*="changeDetail"]',
      debounceAjaxRun
    );

    // === Auto Trigger Once ===
    setTimeout(() => {
      if (![detail_page_en, detail_page_jpn].includes(currentUrl))
        debounceAjaxRun();
    }, 1500);
  }

  $(document).ready(initTaacaaBidExtension);
})();
