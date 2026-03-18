/**
 * TAA CAA Site Extension
 * Content script for taacaa.jp
 */

(function () {
  function initTaacaaBidExtension() {
    const detail_page_jpn ="https://taacaa.jp/app/preinspection/carDetail.view";
    const detail_page_en ="https://taacaa.jp/app/en/preinspection/carDetail.view";
    
    const show_bid = "https://purchase.datawise.pk/api/purchase-data";
    // const show_bid = "http://127.0.0.1:8000/api/purchase-data";

    const extension_submit_endpoint = "https://purchase.datawise.pk/api/extension-vehicle-submit";
    // const extension_submit_endpoint = "http://127.0.0.1:8000/api/extension-vehicle-submit";
    
    const login_endpoint = "https://purchase.datawise.pk/api/login";
    // const login_endpoint = "http://127.0.0.1:8000/api/login";
    
    const currentUrl = window.location.href;

    var site_lang = currentUrl.includes("/en/") ? "en" : "jpn";

    // === Helper Functions ===
    const cleanString = (input) => input.replace(/[^a-zA-Z0-9-]/g, "");
    const getFirstName = (name) => name.split("_")[0];
    const formatDate = (raw) => {
      const value = String(raw || "").trim();
      if (!value) return "";
      return value.replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3");
    };
    const makeUniqueId = (lot, date, model) =>
      `${String(lot).trim().replace(/^0+/, "")}_${String(date)
        .trim()
        .replace(/-/g, "")}_${model}`;
    const getBidColor = (successBid, bidPrice) =>
      bidPrice + bidPrice * 0.1 < successBid / 10 ? "red" : "black";
    const getCookieValue = (cookieName) => {
      const escaped = cookieName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
      return match ? decodeURIComponent(match[1]) : "";
    };
    const getSessionId = () =>
      getCookieValue("sessionid") ||
      getCookieValue("JSESSIONID") ||
      getCookieValue("PHPSESSID") ||
      "";
    const isExtensionContextValid = () => {
      try {
        return !!(chrome && chrome.runtime && chrome.runtime.id);
      } catch (e) {
        return false;
      }
    };
    const getSessionIdFromStorageAsync = () =>
      new Promise((resolve) => {
        if (!isExtensionContextValid() || !chrome?.storage?.local?.get) {
          resolve("");
          return;
        }
        try {
          chrome.storage.local.get(["JSESSIONID"], function (result) {
            if (!isExtensionContextValid() || chrome.runtime?.lastError) {
              resolve("");
              return;
            }
            resolve(result?.JSESSIONID || "");
          });
        } catch (e) {
            resolve("");
        }
      });
    const getSessionIdFromCookieList = (cookies) => {
      if (!Array.isArray(cookies) || !cookies.length) return "";
      const preferred = ["sessionid", "jsessionid", "phpsessid", "sid"];
      for (const name of preferred) {
        const found = cookies.find((c) => String(c.name || "").toLowerCase() === name);
        if (found && found.value) return found.value;
      }
      const loose = cookies.find((c) => /sess|sid/i.test(String(c.name || "")));
      return loose?.value || "";
    };
    const getSessionIdAsync = () =>
      new Promise((resolve) => {
        getSessionIdFromStorageAsync()
          .then((storedSession) => {
            if (storedSession) {
              resolve(storedSession);
              return;
            }

            const localSession = getSessionId();
            if (localSession) {
              if (isExtensionContextValid() && chrome?.storage?.local?.set) {
                try {
                  chrome.storage.local.set({ JSESSIONID: localSession });
                } catch (e) {}
              }
              resolve(localSession);
              return;
            }

            if (!isExtensionContextValid() || !chrome?.runtime?.sendMessage) {
              resolve("");
              return;
            }
            try {
              chrome.runtime.sendMessage(
                { action: "getCookies", domain: window.location.hostname },
                function (cookies) {
                  if (!isExtensionContextValid() || chrome.runtime.lastError) {
                    resolve("");
                    return;
                  }
                  const picked = getSessionIdFromCookieList(cookies);
                  if (picked && chrome?.storage?.local?.set) {
                    try {
                      chrome.storage.local.set({ JSESSIONID: picked });
                    } catch (e) {}
                  }
                  resolve(picked);
                }
              );
            } catch (e) {
              resolve("");
            }
          })
          .catch(() => resolve(""));
      });

    // === Store bid data for modal display ===
    var bidDataStore = {};
    const makeElementDraggable = (selector, handleSelector) => {
      const $element = $(selector);
      if (!$element.length || typeof $element.draggable !== "function") {
        return;
      }

      try {
        if ($element.hasClass("ui-draggable")) {
          $element.draggable("destroy");
        }
        $element.draggable({
          handle: handleSelector,
        });
      } catch (e) {
        console.warn("Failed to enable dragging for", selector, e);
      }
    };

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
        makeElementDraggable('.tc-bid-modal-content', '.tc-bid-modal-header');
        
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

    function htmlToLines($el) {
      const html = $el.html() || "";
      return html
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]*>/g, " ")
        .split("\n")
        .map((x) => x.replace(/\s+/g, " ").trim())
        .filter(Boolean);
    }

    function pickLotNoFromReference(raw) {
      const text = String(raw || "").trim();
      if (!text) return "";

      const normalizedDigits = text
        .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 65248));

      // Remove alphabets as requested and keep numeric lot reference.
      const noAlpha = normalizedDigits.replace(/[A-Za-z]/g, " ");
      const strongMatch = noAlpha.match(/\b\d{3,}\b/);
      if (strongMatch) return strongMatch[0];

      return noAlpha.replace(/[^\d]/g, "");
    }

    function parseAuctionMetaFromRow($tr, layout, selectedDate) {
      const rowMeta = {
        lot_no: "",
        auction_company: "",
        auction_date: selectedDate,
      };

      // Target the row like: <tr id="result1...."> which contains
      // 1st td => "date<br>auction company" and 2nd td => lot span.blue09.
      let $metaRow = $tr;
      if (!String($metaRow.attr("id") || "").startsWith("result1")) {
        const $resultRow = $metaRow.nextAll("tr[id^='result1']").first();
        if ($resultRow.length) {
          $metaRow = $resultRow;
        }
      }

      const hasRefSpan = $metaRow.find("td").eq(1).find("span.blue09").length > 0;
      const hasDateCell = /\d{1,2}\/\d{1,2}/.test($metaRow.find("td").eq(0).text());
      if (!hasRefSpan && !hasDateCell) {
        const $nextRow = $tr.next("tr");
        if ($nextRow.length) {
          $metaRow = $nextRow;
        }
      }

      // Lot no: pick from span after div in 2nd row's reference cell.
      const lotCandidates = [
        $metaRow.find("td").eq(1).children("span").first().text().trim(),
        $metaRow.find("td").eq(1).find("span.blue09").first().text().trim(),
        $metaRow.find("td").eq(1).find("a").first().text().trim(),
        $metaRow.find("td").eq(1).text().trim(),
      ];
      for (const candidate of lotCandidates) {
        const picked = pickLotNoFromReference(candidate);
        if (picked) {
          rowMeta.lot_no = picked;
          break;
        }
      }

      const firstCell = $metaRow.find("td").eq(0);
      const firstCellLines = htmlToLines(firstCell);
      // As requested: before <br> is date, after <br> is auction company.
      if (firstCellLines.length >= 2) {
        rowMeta.auction_company = firstCellLines[1];
      } else if (firstCellLines.length === 1) {
        rowMeta.auction_company = firstCellLines[0];
      }

      // Auction date from first line of first td (e.g. "2/20（Fri）")
      const dateSource = firstCellLines[0] || firstCell.text().trim();
      const mdMatch = dateSource.match(/(\d{1,2})\/(\d{1,2})/);
      if (mdMatch && selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
        const year = selectedDate.slice(0, 4);
        rowMeta.auction_date = `${year}-${mdMatch[1].padStart(2, "0")}-${mdMatch[2].padStart(2, "0")}`;
      } else {
        // Keep selected date aligned with API keying when row date is unavailable.
        rowMeta.auction_date = selectedDate;
      }

      return rowMeta;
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
      const domIdByLotModel = {};
      const seenCarKeys = new Set();
      const weekValue = $("#week").val();
      const selectedDate = formatDate(weekValue) || normalizeAuctionDate(weekValue || "");
      const rows = $("table.favmove tbody tr[align='center']").toArray();
      if (!rows.length) return;

      for (let i = 0; i < rows.length; i++) {
        if (
          (pageLayout === "withpic" && i < 2) ||
          (pageLayout === "without_pic" && i < 1)
        )
          continue;
        const $tr = $(rows[i]);
        const meta = parseAuctionMetaFromRow($tr, pageLayout, selectedDate);
        const lot_no = meta.lot_no;
        const auction_company = meta.auction_company;
        const auction_date = meta.auction_date;
        if (!lot_no) continue;

        // Resolve actual detail row (result1...) for reliable extraction.
        let $detailRow = $tr;
        if (!String($detailRow.attr("id") || "").startsWith("result1")) {
          const $resultRow = $detailRow.nextAll("tr[id^='result1']").first();
          if ($resultRow.length) {
            $detailRow = $resultRow;
          }
        }

        // In result1 row, model code/chassis modal is usually in td index 3.
        let td = $detailRow.find("td").eq(3);
        if (!td.length || !td.text().trim()) {
          td =
            pageLayout === "withpic"
              ? $tr.next().next().find("td").eq(4)
              : $tr.find("td").eq(5);
        }
        const { modal, chassis, number } = parseChassis(td);
        if (!modal) continue;

        const idDate = selectedDate || auction_date || "";
        const uniqueKey = `${lot_no}|${idDate}|${modal}`;
        if (seenCarKeys.has(uniqueKey)) continue;
        seenCarKeys.add(uniqueKey);

        // Keep a stable per-row id and also map by lot+model for resilient API response matching.
        const divId = makeUniqueId(lot_no, idDate, modal);
        domIdByLotModel[`${normalizeLotNo(lot_no)}|${cleanString(modal)}`] = divId;
        const div = `<div class='append_bids bid-header' id='${divId}' style='width:240px;margin:0 auto;'></div>`;
        // In result1 row, bid/status cell is usually the last td.
        let targetCell = $detailRow.find("td").last();
        if (!targetCell.length) {
          targetCell =
            pageLayout === "withpic"
              ? $tr.next().next().find("td").eq(10)
              : $tr.find("td").eq(11);
        }
        targetCell.prepend(div);
        cars.push({
          date: idDate,
          lot_no,
          chassis,
          chassis_number: number,
          chassis_modal: modal,
          auction_company: auction_company,
          auction_date: auction_date,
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
          const othersArray = Array.isArray(res?.other)
            ? res.other 
            : (res?.other && typeof res.other === 'object' ? Object.values(res.other) : []);
          othersArray.forEach((other) => {
            const otherLot = normalizeLotNo(other?.lot_no || "");
            const otherModel = cleanString(other?.chassis_code || "");
            const mappedId = domIdByLotModel[`${otherLot}|${otherModel}`];
            const fallbackKey = makeUniqueId(
              otherLot,
              selectedDate || normalizeAuctionDate(other?.auction_date || ""),
              otherModel
            );
            const key = mappedId || fallbackKey;
            if (key) {
              if (!othersByKey[key]) othersByKey[key] = [];
              othersByKey[key].push(other);
            }
          });

          const dataArray = Array.isArray(res?.data)
            ? res.data
            : (res?.data && typeof res.data === 'object' ? Object.values(res.data) : []);
          if (!dataArray.length) {
            console.warn("Show Bid API returned no data:", res);
            return;
          }

          for (const record of dataArray) {
            const recordLot = normalizeLotNo(record?.lot_no || "");
            const recordModel = cleanString(record?.chassis_code || "");
            const mappedId = domIdByLotModel[`${recordLot}|${recordModel}`];
            var id = mappedId || makeUniqueId(
              recordLot,
              selectedDate || normalizeAuctionDate(record?.auction_date || ""),
              recordModel
            );
            if (!id || $(`#${id}`).length === 0) {
              continue;
            }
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
              date: selectedDate,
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

    // === Car Detail Page & Auction List Page Functionality ===
    // "Add Details" button on model/image popup is disabled.
    
    // === Car Detail Page Button ===
    // Check if we're on the detail page and add button
    if ([detail_page_en, detail_page_jpn].includes(currentUrl)) {
      initCarDetailPageButton();
    }

    /**
     * Initialize image detail window functionality for both detail page and auction list
     */
    function initImageDetailWindow() {
      console.log('Initializing image detail window features');
      
      // Store clicked vehicle row data
      let clickedVehicleData = null;
      
      // Monitor for vehicle image clicks in auction list
      $(document).on('click', 'table img, .list-body-image img, img[src*="car"], img[alt*="car"], .vehicle-image img', function(e) {
        const $img = $(this);
        const $row = $img.closest('tr, .row, .vehicle-row, [class*="row"]');
        
        // Extract vehicle data from the row
        if ($row.length) {
          clickedVehicleData = extractVehicleDataFromRow($row);
          console.log('Vehicle data extracted:', clickedVehicleData);
        }
        
        // Wait for detail window to open
        setTimeout(function() {
          checkAndAddButtonToDetailWindow();
        }, 300);
      });
      
      // Monitor for image click and detail window opening
      // Use MutationObserver to detect when detail window/modal opens
      const observer = new MutationObserver(function(mutations) {
        mutations.forEach(function(mutation) {
          if (mutation.addedNodes.length) {
            setTimeout(function() {
              checkAndAddButtonToDetailWindow(clickedVehicleData);
            }, 200);
          }
        });
      });

      // Start observing
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });

      // Also check on any image clicks
      $(document).on('click', 'img, a[href*="image"], .gallery img, .thumbnail img', function() {
        setTimeout(function() {
          checkAndAddButtonToDetailWindow(clickedVehicleData);
        }, 300);
      });

      // Initial check for already visible windows
      setTimeout(function() {
        checkAndAddButtonToDetailWindow();
      }, 1000);
    }
    
    /**
     * Check for detail windows and add button
     */
    function checkAndAddButtonToDetailWindow(vehicleData = null) {
      // Check for common lightbox/modal patterns
      const detailWindows = [
        '.lightbox',
        '.modal',
        '.popup',
        '#imageViewer',
        '.image-viewer',
        '.gallery-modal',
        '[class*="lightbox"]',
        '[class*="modal"]',
        '[id*="image"]',
        '[id*="viewer"]',
        '[class*="detail"]',
        '[class*="popup"]'
      ];
      
      detailWindows.forEach(function(selector) {
        try {
          const $window = $(selector);
          if ($window.length && $window.is(':visible') && $window.css('display') !== 'none') {
            // Check if button already added
            if ($window.find('#tc-detail-action-btn').length === 0) {
              addActionButtonToDetailWindow($window, vehicleData);
            }
          }
        } catch(e) {
          // Ignore errors for invalid selectors
        }
      });
    }
    
    /**
     * Extract vehicle data from table row
     */
    function extractVehicleDataFromRow($row) {
      const data = {};
      
      try {
        // Try to extract data from common table structures
        // Model Grade
        data.model = $row.find('td').eq(0).text().trim() || 
                    $row.find('[class*="model"]').text().trim() ||
                    '';
        
        // Bid Date / Auction Date
        data.bid_date = $row.find('td').eq(1).text().trim() ||
                       $row.find('[class*="date"]').text().trim() ||
                       '';
        
        // Site Ref. No. / Lot Number
        data.lot_number = $row.find('td').eq(2).text().trim() ||
                         $row.find('[class*="lot"]').text().trim() ||
                         $row.find('[class*="ref"]').text().trim() ||
                         '';
        
        // Year
        data.year = $row.find('td').eq(3).text().trim() ||
                   $row.find('[class*="year"]').text().trim() ||
                   '';
        
        // CC/Fuel
        data.cc_fuel = $row.find('td').eq(4).text().trim() ||
                      $row.find('[class*="cc"]').text().trim() ||
                      '';
        
        // Model Code
        data.model_code = $row.find('td').eq(5).text().trim() ||
                         $row.find('[class*="code"]').text().trim() ||
                         '';
        
        // Car No.
        data.car_no = $row.find('td').eq(6).text().trim() ||
                     $row.find('[class*="car-no"]').text().trim() ||
                     '';
        
        // Auction Company (from bid date column usually)
        const bidDateText = data.bid_date || '';
        const companyMatch = bidDateText.match(/TAA[A-Z]+|CAA[A-Z]+/);
        data.auction_company = companyMatch ? companyMatch[0] : '';
        
        // Price / Bid Price
        data.bid_price = $row.find('input[type="text"]').val() ||
                        $row.find('[class*="price"]').text().trim() ||
                        $row.find('[class*="bid"]').text().trim() ||
                        '';
        
        // Color
        data.color = $row.find('td').eq(10).text().trim() ||
                    $row.find('[class*="color"]').text().trim() ||
                    '';

        // Car image URLs from row (all thumbnails/previews in row)
        const rowImageUrls = [];
        $row.find('img').each(function () {
          const candidates = [
            $(this).attr('src'),
            $(this).attr('data-src'),
            $(this).attr('data-original'),
            $(this).attr('data-lazy'),
            $(this).attr('data-zoom-image'),
          ];
          candidates.forEach(function (candidate) {
            const normalized = normalizeUrl(candidate || '');
            if (isLikelyImageUrl(normalized)) {
              rowImageUrls.push(normalized);
            }
          });
        });
        data.car_img_urls = Array.from(new Set(rowImageUrls));
        if (data.car_img_urls.length) {
          data.car_img_url = data.car_img_urls[0];
        }
        
      } catch(e) {
        console.error('Error extracting vehicle data:', e);
      }
      
      return data;
    }

    /**
     * Add action button to detail window
     */
    function addActionButtonToDetailWindow($window, vehicleData = null) {
      console.log('Adding action button to detail window');
      
      // Create button
      const buttonHTML = `
        <button id="tc-detail-action-btn" 
          style="
            position: absolute;
            top: 10px;
            right: 10px;
            z-index: 10002;
            padding: 8px 16px;
            background-color: #4CAF50;
            color: white;
            border: none;
            border-radius: 5px;
            cursor: pointer;
            font-size: 14px;
            font-weight: bold;
            box-shadow: 0 2px 5px rgba(0,0,0,0.3);
          "
          title="Open Detail Form"
          data-vehicle-data='${JSON.stringify(vehicleData || {})}'>
          Add Details
        </button>
      `;
      
      // Make sure window has relative positioning for absolute button
      if ($window.css('position') === 'static') {
        $window.css('position', 'relative');
      }
      
      // Append button
      $window.append(buttonHTML);
      
      // Handle button click
      $(document).off('click', '#tc-detail-action-btn').on('click', '#tc-detail-action-btn', function(e) {
        e.preventDefault();
        e.stopPropagation();
        const btnData = $(this).data('vehicle-data') || vehicleData;
        openDetailFormModal(btnData);
      });
    }

    /**
     * Open detail form modal
     */
    function openDetailFormModal(vehicleData = null) {
      // Check if modal already exists
      if ($('#tc-detail-form-modal').length > 0) {
        $('#tc-detail-form-modal').show();
        makeElementDraggable('#tc-detail-form-modal .tc-detail-form-modal-content', '.tc-detail-form-modal-header');
        $('#tc-detail-form').data('vehicle-data', vehicleData || {});
        // Update with new data if provided
        if (vehicleData) {
          populateFormWithVehicleData(vehicleData);
        }
        return;
      }

      // Create modal HTML
      const modalHTML = `
        <div id="tc-detail-form-modal" class="tc-detail-form-modal" style="
          display: none;
          position: fixed;
          z-index: 10003;
          left: 0;
          top: 0;
          width: 100%;
          height: 100%;
          overflow: auto;
          background-color: transparent;
        ">
          <div class="tc-detail-form-modal-content" style="
            background-color: #fefefe;
            margin: 5% auto;
            padding: 20px;
            border: 1px solid #888;
            width: 82%;
            max-width: 425px;
            border-radius: 10px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.3);
            color: #222;
          ">
            <div class="tc-detail-form-modal-header" style="
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 20px;
              padding-bottom: 10px;
              border-bottom: 2px solid #eee;
            ">
              <h2 style="margin: 0; color: #333;">Car Details Form</h2>
              <span class="tc-detail-form-close" style="
                color: #aaa;
                font-size: 28px;
                font-weight: bold;
                cursor: pointer;
              ">&times;</span>
            </div>
            <div class="tc-detail-form-modal-body" id="tc-detail-form-body">
              <form id="tc-detail-form">
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Chassis Number:</label>
                    <input type="text" id="tc-chassis-number" name="chassis_number" 
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;" 
                      placeholder="Enter chassis number" />
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Remarks:</label>
                    <input type="text" id="tc-remarks" name="remarks"
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;"
                      placeholder="Enter remarks" />
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Body Type:</label>
                    <select id="tc-body-type" name="body_type" 
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;">
                      <option value="">Loading body types...</option>
                    </select>
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Fuel Type:</label>
                    <select id="tc-fuel-type" name="fuel_type"
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;">
                      <option value="">Loading fuel types...</option>
                    </select>
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Drive Type:</label>
                    <select id="tc-drive-type" name="drive_type"
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;">
                      <option value="">Loading drive types...</option>
                    </select>
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Mileage:</label>
                    <input type="number" id="tc-mileage" name="mileage" 
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;" 
                      placeholder="Enter mileage" step="0.01" />
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Seats:</label>
                    <input type="number" id="tc-seats" name="seats" 
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;" 
                      placeholder="Enter number of seats" min="1" max="20" />
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Registration Month:</label>
                    <input type="text" id="tc-reg-month" name="reg_month" 
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;" 
                      placeholder="YYYY/MM" />
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Car Doors:</label>
                    <input type="number" id="tc-car-doors" name="car_doors" 
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;" 
                      placeholder="Enter number of doors" min="2" max="6" />
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Interior Color:</label>
                    <select id="tc-interior-color" name="interior_color" 
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;">
                      <option value="">Loading colors...</option>
                    </select>
                  </div>

                  <div style="margin-bottom: 0;">
                    <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #333;">Purchase Price:</label>
                    <input type="number" id="tc-purchase-price" name="purchase_price"
                      style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box;"
                      placeholder="Enter purchase price" step="0.01" min="0" />
                  </div>
                </div>

                <div style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 20px;">
                  <button type="button" id="tc-form-cancel" style="
                    padding: 10px 20px;
                    background-color: #f44336;
                    color: white;
                    border: none;
                    border-radius: 5px;
                    cursor: pointer;
                    font-size: 14px;
                  ">Cancel</button>
                  <button type="submit" id="tc-form-submit" style="
                    padding: 10px 20px;
                    background-color: #4CAF50;
                    color: white;
                    border: none;
                    border-radius: 5px;
                    cursor: pointer;
                    font-size: 14px;
                  ">Submit</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      `;

      // Append modal to body
      $('body').append(modalHTML);
      makeElementDraggable('#tc-detail-form-modal .tc-detail-form-modal-content', '.tc-detail-form-modal-header');
      $('#tc-detail-form').data('vehicle-data', vehicleData || {});

      // Show modal
      $('#tc-detail-form-modal').fadeIn(300);

      // Populate form with vehicle data if available
      if (vehicleData) {
        populateFormWithVehicleData(vehicleData);
      } else {
        // Try to extract data from page if available
        extractCarDataFromPage();
      }

      // Load interior colors and body types from API
      loadInteriorColors();
      loadBodyTypes();
      loadFuelTypes();
      loadDriveTypes();

      // Close modal handlers
      $('.tc-detail-form-close, #tc-form-cancel').on('click', function() {
        $('#tc-detail-form-modal').fadeOut(300);
      });

      // Close on outside click
      $('#tc-detail-form-modal').on('click', function(e) {
        if ($(e.target).attr('id') === 'tc-detail-form-modal') {
          $('#tc-detail-form-modal').fadeOut(300);
        }
      });

      // Form submit handler
      $('#tc-detail-form').on('submit', function(e) {
        e.preventDefault();
        handleDetailFormSubmit();
      });
    }

    /**
     * Load body types from API
     */
    function loadBodyTypes() {
      const $select = $('#tc-body-type');
      
      // Show loading state
      $select.html('<option value="">Loading body types...</option>');
      $select.prop('disabled', true);
      
      // Get auth token if available
      const authToken = localStorage.getItem("auth_token");
      const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };
      
      if (authToken) {
        headers['Authorization'] = 'Bearer ' + authToken;
      }
      
      // Make API call - assuming similar endpoint structure
      $.ajax({
        type: "GET",
        url: "https://invoice.njpurchase.com/api/body-types",
        headers: headers,
        timeout: 10000,
        success: function(response) {
          console.log('Body types loaded:', response);
          
          // Clear and populate select
          $select.html('<option value="">Select Body Type</option>');
          
          // Handle different response formats
          let bodyTypes = [];
          if (Array.isArray(response)) {
            bodyTypes = response;
          } else if (response.data && Array.isArray(response.data)) {
            bodyTypes = response.data;
          } else if (response.body_types && Array.isArray(response.body_types)) {
            bodyTypes = response.body_types;
          } else if (typeof response === 'object') {
            // If it's an object, convert to array
            bodyTypes = Object.values(response);
          }
          
          // Populate options
          bodyTypes.forEach(function(bodyType) {
            let value = '';
            let label = '';
            
            if (typeof bodyType === 'string') {
              value = bodyType;
              label = bodyType;
            } else if (typeof bodyType === 'object') {
              value = bodyType.id || bodyType.value || bodyType.name || bodyType.code || '';
              label = bodyType.name || bodyType.label || bodyType.value || bodyType.code || value;
            }
            
            if (value && label) {
              $select.append(`<option value="${value}">${label}</option>`);
            }
          });
          
          $select.prop('disabled', false);
        },
        error: function(xhr, status, error) {
          console.error('Error loading body types:', error);
          $select.html('<option value="">Error loading body types</option>');
          $select.prop('disabled', false);
          
          // Show error message
          if (xhr.status === 401) {
            console.warn('Authentication required for body types API');
          }
        }
      });
    }
    
    /**
     * Load interior colors from API
     */
    function loadInteriorColors() {
      const $select = $('#tc-interior-color');
      
      // Show loading state
      $select.html('<option value="">Loading colors...</option>');
      $select.prop('disabled', true);
      
      // Get auth token if available
      const authToken = localStorage.getItem("auth_token");
      const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };
      
      if (authToken) {
        headers['Authorization'] = 'Bearer ' + authToken;
      }
      
      // Make API call
      $.ajax({
        type: "GET",
        url: "https://invoice.njpurchase.com/api/colors",
        headers: headers,
        timeout: 10000,
        success: function(response) {
          console.log('Interior colors loaded:', response);
          
          // Clear and populate select
          $select.html('<option value="">Select Interior Color</option>');
          
          // Handle different response formats
          let colors = [];
          if (Array.isArray(response)) {
            colors = response;
          } else if (response.data && Array.isArray(response.data)) {
            colors = response.data;
          } else if (response.colors && Array.isArray(response.colors)) {
            colors = response.colors;
          } else if (typeof response === 'object') {
            // If it's an object, convert to array
            colors = Object.values(response);
          }
          
          // Populate options
          colors.forEach(function(color) {
            let value = '';
            let label = '';
            
            if (typeof color === 'string') {
              value = color;
              label = color;
            } else if (typeof color === 'object') {
              value = color.id || color.value || color.name || color.code || '';
              label = color.name || color.label || color.value || color.code || value;
            }
            
            if (value && label) {
              $select.append(`<option value="${value}">${label}</option>`);
            }
          });
          
          $select.prop('disabled', false);
        },
        error: function(xhr, status, error) {
          console.error('Error loading interior colors:', error);
          $select.html('<option value="">Error loading colors</option>');
          $select.prop('disabled', false);
          
          // Show error message
          if (xhr.status === 401) {
            console.warn('Authentication required for interior colors API');
          }
        }
      });
    }

    /**
     * Load fuel types from invoice API
     */
    function loadFuelTypes() {
      const $select = $('#tc-fuel-type');
      $select.html('<option value="">Loading fuel types...</option>');
      $select.prop('disabled', true);

      const authToken = localStorage.getItem("auth_token");
      const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };
      if (authToken) {
        headers['Authorization'] = 'Bearer ' + authToken;
      }

      $.ajax({
        type: "GET",
        url: "https://invoice.njpurchase.com/api/fuel-types",
        headers: headers,
        timeout: 10000,
        success: function(response) {
          let fuelTypes = [];
          if (Array.isArray(response)) {
            fuelTypes = response;
          } else if (response.data && Array.isArray(response.data)) {
            fuelTypes = response.data;
          } else if (response.fuel_types && Array.isArray(response.fuel_types)) {
            fuelTypes = response.fuel_types;
          } else if (typeof response === 'object') {
            fuelTypes = Object.values(response);
          }

          $select.html('<option value="">Select Fuel Type</option>');
          fuelTypes.forEach(function(fuel) {
            let value = '';
            let label = '';
            if (typeof fuel === 'string') {
              value = fuel;
              label = fuel;
            } else if (typeof fuel === 'object') {
              value = fuel.id || fuel.value || fuel.name || fuel.code || '';
              label = fuel.name || fuel.label || fuel.value || fuel.code || value;
            }
            if (value && label) {
              $select.append(`<option value="${value}">${label}</option>`);
            }
          });
          $select.prop('disabled', false);
        },
        error: function(xhr, status, error) {
          console.error('Error loading fuel types:', error);
          $select.html('<option value="">Error loading fuel types</option>');
          $select.prop('disabled', false);
        }
      });
    }

    /**
     * Load drive types from invoice API
     */
    function loadDriveTypes() {
      const $select = $('#tc-drive-type');
      $select.html('<option value="">Loading drive types...</option>');
      $select.prop('disabled', true);

      const authToken = localStorage.getItem("auth_token");
      const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };
      if (authToken) {
        headers['Authorization'] = 'Bearer ' + authToken;
      }

      $.ajax({
        type: "GET",
        url: "https://invoice.njpurchase.com/api/drive-types",
        headers: headers,
        timeout: 10000,
        success: function(response) {
          let driveTypes = [];
          if (Array.isArray(response)) {
            driveTypes = response;
          } else if (response.data && Array.isArray(response.data)) {
            driveTypes = response.data;
          } else if (response.drive_types && Array.isArray(response.drive_types)) {
            driveTypes = response.drive_types;
          } else if (typeof response === 'object') {
            driveTypes = Object.values(response);
          }

          $select.html('<option value="">Select Drive Type</option>');
          driveTypes.forEach(function(drive) {
            let value = '';
            let label = '';
            if (typeof drive === 'string') {
              value = drive;
              label = drive;
            } else if (typeof drive === 'object') {
              value = drive.id || drive.value || drive.name || drive.code || '';
              label = drive.name || drive.label || drive.value || drive.code || value;
            }
            if (value && label) {
              $select.append(`<option value="${value}">${label}</option>`);
            }
          });
          $select.prop('disabled', false);
        },
        error: function(xhr, status, error) {
          console.error('Error loading drive types:', error);
          $select.html('<option value="">Error loading drive types</option>');
          $select.prop('disabled', false);
        }
      });
    }
    
    /**
     * Populate form with vehicle data
     */
    function populateFormWithVehicleData(data) {
      if (!data) return;
      
      if (data.chassis_number || data.model_code) {
        $('#tc-chassis-number').val(data.chassis_number || data.model_code);
      }
      if (data.body_type) {
        $('#tc-body-type').val(data.body_type);
      }
      if (data.fuel_type || data.fuelType) {
        $('#tc-fuel-type').val(data.fuel_type || data.fuelType);
      }
      if (data.drive_type || data.driveType) {
        $('#tc-drive-type').val(data.drive_type || data.driveType);
      }
      if (data.mileage) {
        $('#tc-mileage').val(data.mileage);
      }
      if (data.seats) {
        $('#tc-seats').val(data.seats);
      }
      if (data.reg_month || data.registration_month) {
        const rawRegMonth = data.reg_month || data.registration_month;
        const normalizedRegMonth = String(rawRegMonth).replace('-', '/');
        $('#tc-reg-month').val(normalizedRegMonth);
      }
      if (data.car_doors || data.doors) {
        $('#tc-car-doors').val(data.car_doors || data.doors);
      }
      if (data.interior_color) {
        $('#tc-interior-color').val(data.interior_color);
      }
      if (data.purchase_price || data.bid_price) {
        const rawPrice = String(data.purchase_price || data.bid_price || '');
        const cleanPrice = rawPrice.replace(/[^0-9.]/g, '');
        if (cleanPrice) {
          $('#tc-purchase-price').val(cleanPrice);
        }
      }
      if (data.remarks || data.remark || data.notes) {
        $('#tc-remarks').val(data.remarks || data.remark || data.notes);
      }
    }
    
    /**
     * Extract car data from page and populate form
     */
    function extractCarDataFromPage() {
      // Try to extract chassis, mileage, seats, etc. from the page
      // This is site-specific and may need adjustment based on actual DOM structure
      
      // Look for common patterns
      const chassis = $('td:contains("Chassis"), th:contains("Chassis")').next().text().trim() ||
                     $('[class*="chassis"]').first().text().trim() ||
                     '';
      
      const mileage = $('td:contains("Mileage"), th:contains("Mileage"), td:contains("Odo")').next().text().trim() ||
                     $('[class*="mileage"]').first().text().trim() ||
                     $('[class*="odo"]').first().text().trim() ||
                     '';
      
      const seats = $('td:contains("Seats"), th:contains("Seats")').next().text().trim() ||
                   $('[class*="seat"]').first().text().trim() ||
                   '';
      
      const regMonth = $('td:contains("Reg"), th:contains("Reg"), td:contains("Registration")').next().text().trim() ||
                      $('[class*="reg"]').first().text().trim() ||
                      '';
      
      const doors = $('td:contains("Doors"), th:contains("Doors")').next().text().trim() ||
                   $('[class*="door"]').first().text().trim() ||
                   '';

      // Populate form fields if found
      if (chassis) $('#tc-chassis-number').val(chassis);
      if (mileage) {
        // Clean mileage (remove commas, extract numbers)
        const cleanMileage = mileage.replace(/[^0-9.]/g, '');
        if (cleanMileage) $('#tc-mileage').val(cleanMileage);
      }
      if (seats) {
        const cleanSeats = seats.replace(/[^0-9]/g, '');
        if (cleanSeats) $('#tc-seats').val(cleanSeats);
      }
      if (regMonth) {
        // Try to parse registration month
        const monthMatch = regMonth.match(/(\d{4})\/(\d{2})/);
        if (monthMatch) {
          $('#tc-reg-month').val(`${monthMatch[1]}/${monthMatch[2]}`);
        }
      }
      if (doors) {
        const cleanDoors = doors.replace(/[^0-9]/g, '');
        if (cleanDoors) $('#tc-car-doors').val(cleanDoors);
      }
    }

    /**
     * Handle form submission
     */
    async function handleDetailFormSubmit() {
      const modalVehicleData = $('#tc-detail-form').data('vehicle-data') || {};
      const domMeta = extractAuctionMetaFromDom();
      const authToken = localStorage.getItem("auth_token");
      const sessionId = await getSessionIdAsync();
      const popupImageUrls = Array.isArray(modalVehicleData.car_img_urls) && modalVehicleData.car_img_urls.length
        ? modalVehicleData.car_img_urls
        : getPopupImageUrls();
      const fallbackImage = modalVehicleData.car_img_url || popupImageUrls[0] || '';
      const normalizedDomAuctionDate = normalizeAuctionDate(domMeta.auction_date || '');
      const normalizedModalAuctionDate = normalizeAuctionDate(modalVehicleData.bid_date || '');
      const resolvedAuctionDate = normalizedDomAuctionDate || normalizedModalAuctionDate;

      const formData = {
        chassis_number: $('#tc-chassis-number').val(),
        chassis_no: $('#tc-chassis-number').val(),
        chassis: $('#tc-chassis-number').val(),
        body_type: $('#tc-body-type').val(),
        fuel_type: $('#tc-fuel-type').val(),
        drive_type: $('#tc-drive-type').val(),
        mileage: $('#tc-mileage').val(),
        seats: $('#tc-seats').val(),
        reg_month: $('#tc-reg-month').val(),
        car_doors: $('#tc-car-doors').val(),
        interior_color: $('#tc-interior-color').val(),
        purchase_price: $('#tc-purchase-price').val(),
        remarks: $('#tc-remarks').val(),
        remark: $('#tc-remarks').val(),
        lot_no: normalizeLotNo((modalVehicleData.lot_number || domMeta.lot_no || '')),
        auction_date: resolvedAuctionDate,
        auction_company_name: modalVehicleData.auction_company || domMeta.auction_company_name || '',
        car_img_urls: popupImageUrls,
        car_img_url: fallbackImage,
        sessionid: sessionId,
        action: 'tcc_wp_overall_bid',
        source_url: window.location.href
      };

      console.log('Form submitted with data:', formData);

      // Check if user is authenticated
      if (!authToken) {
        alert("Please login first to submit details.");
        return;
      }

      $.ajax({
        type: "POST",
        url: extension_submit_endpoint,
        headers: {
          'Authorization': 'Bearer ' + authToken,
          'Accept': 'application/json'
        },
        data: formData,
        success: function(res) {
          requestImageDownloads(popupImageUrls, formData.chassis_number);
          alert("Details saved successfully!");
          $('#tc-detail-form-modal').fadeOut(300);
          $('#tc-detail-form')[0].reset();
        },
        error: function(xhr) {
          alert("Error saving details. Please try again.");
          console.error("Error:", xhr);
        }
      });
    }
    
    /**
     * Initialize button on car detail page
     */
    function initCarDetailPageButton() {
      console.log('Initializing car detail page button');
      
      // Wait for page to load
      setTimeout(function() {
        // Check if button already exists
        if ($('#tc-detail-page-btn').length > 0) {
          return;
        }
        
        // Extract vehicle data from detail page
        const vehicleData = extractVehicleDataFromDetailPage();
        
        // Create floating button
        const buttonHTML = `
          <button id="tc-detail-page-btn" 
            style="
              position: fixed;
              bottom: 20px;
              right: 20px;
              z-index: 10001;
              padding: 12px 24px;
              background-color: #4CAF50;
              color: white;
              border: none;
              border-radius: 25px;
              cursor: pointer;
              font-size: 16px;
              font-weight: bold;
              box-shadow: 0 4px 8px rgba(0,0,0,0.3);
              transition: all 0.3s;
            "
            title="Open Detail Form"
            data-vehicle-data='${JSON.stringify(vehicleData || {})}'>
            📝 Add Details
          </button>
        `;
        
        // Append button to body
        $('body').append(buttonHTML);
        
        // Add hover effect
        $('#tc-detail-page-btn').hover(
          function() {
            $(this).css({
              'background-color': '#45a049',
              'transform': 'scale(1.05)',
              'box-shadow': '0 6px 12px rgba(0,0,0,0.4)'
            });
          },
          function() {
            $(this).css({
              'background-color': '#4CAF50',
              'transform': 'scale(1)',
              'box-shadow': '0 4px 8px rgba(0,0,0,0.3)'
            });
          }
        );
        
        // Handle button click
        $('#tc-detail-page-btn').on('click', function(e) {
          e.preventDefault();
          e.stopPropagation();
          const btnData = $(this).data('vehicle-data') || vehicleData;
          openDetailFormModal(btnData);
        });
        
        console.log('Car detail page button added');
      }, 1000);
    }
    
    /**
     * Extract vehicle data from car detail page
     */
    function extractVehicleDataFromDetailPage() {
      const data = {};
      
      try {
        // Try to extract data from detail page
        // This will vary based on the actual page structure
        
        // Look for common patterns in detail pages
        $('table tr, .detail-row, [class*="detail"]').each(function() {
          const $row = $(this);
          const label = $row.find('th, td:first-child, [class*="label"]').text().trim().toLowerCase();
          const value = $row.find('td:last-child, [class*="value"]').text().trim();
          
          if (label.includes('lot') || label.includes('ref')) {
            data.lot_number = value;
          } else if (label.includes('chassis') || label.includes('frame')) {
            data.chassis_number = value;
          } else if (label.includes('model') || label.includes('grade')) {
            data.model = value;
          } else if (label.includes('auction') && label.includes('company')) {
            data.auction_company = value;
          } else if (label.includes('date') || label.includes('bid date')) {
            data.bid_date = value;
            // Try to extract auction company from date field
            const companyMatch = value.match(/TAA[A-Z]+|CAA[A-Z]+/);
            if (companyMatch && !data.auction_company) {
              data.auction_company = companyMatch[0];
            }
          } else if (label.includes('price') || label.includes('bid')) {
            data.bid_price = value.replace(/[^0-9.]/g, '');
          } else if (label.includes('color')) {
            data.color = value;
          }
        });

        const popupImageUrls = getPopupImageUrls();
        data.car_img_urls = popupImageUrls;
        if (popupImageUrls.length) {
          data.car_img_url = popupImageUrls[0];
        }
        
        // Also try direct text extraction
        const pageText = $('body').text();
        
        // Extract lot number patterns
        if (!data.lot_number) {
          const lotMatch = pageText.match(/Lot[:\s]+([A-Z0-9\/]+)|Ref[:\s]+([A-Z0-9\/]+)/i);
          if (lotMatch) {
            data.lot_number = lotMatch[1] || lotMatch[2];
          }
        }
        
        // Extract model code
        if (!data.model_code) {
          const modelCodeMatch = pageText.match(/Model[:\s]+Code[:\s]+([A-Z0-9\s]+)/i);
          if (modelCodeMatch) {
            data.model_code = modelCodeMatch[1].trim();
          }
        }
        
        // Extract auction company from URL or page
        if (!data.auction_company) {
          const urlMatch = currentUrl.match(/TAA[A-Z]+|CAA[A-Z]+/);
          if (urlMatch) {
            data.auction_company = urlMatch[0];
          }
        }
        
        console.log('Extracted vehicle data from detail page:', data);
        
      } catch(e) {
        console.error('Error extracting vehicle data from detail page:', e);
      }
      
      return data;
    }

    function extractAuctionMetaFromDom() {
      const meta = {
        lot_no: '',
        auction_date: '',
        auction_company_name: '',
      };

      try {
        const referenceYear = String($("#week").val() || "").match(/^(\d{4})/)?.[1] || String(new Date().getFullYear());
        const selectedDateFromWeek = ($("#week").length && $("#week").val()) ? formatDate($("#week").val()) : '';
        const $firstResultRow = $('table.favmove tbody tr[id^="result1"]').first();
        const $thirdRowFallback = $('table.favmove tbody tr').eq(2);
        const $sourceRow = $firstResultRow.length ? $firstResultRow : $thirdRowFallback;

        // Lot no from required location:
        // Prefer result1 row -> 2nd td -> span.blue09
        const lotFromBlueSpan =
          $sourceRow.find('td').eq(1).find('span.blue09').first().text().trim() ||
          '';

        // Fallback: Site Ref. No column/value
        const siteRefText =
          $('th:contains("Site Ref"), th:contains("Reference"), td:contains("Site Ref"), td:contains("Reference")').next().first().text().trim() ||
          $('td:contains("Site Ref"), td:contains("Reference")').parent().find('td').eq(1).text().trim() ||
          $('[class*="ref"]').first().text().trim() ||
          $('[class*="site-ref"]').first().text().trim() ||
          '';
        meta.lot_no = normalizeLotNo(lotFromBlueSpan || siteRefText);

        // Auction date from same result row: 1st td -> before <br> (e.g. 2/21（Sat）)
        const firstTdLines = htmlToLines($sourceRow.find('td').eq(0));
        const dateFromResultRow = firstTdLines[0] || '';

        const rawAuctionDate = dateFromResultRow || selectedDateFromWeek || '';
        meta.auction_date = normalizeAuctionDate(rawAuctionDate, referenceYear);

        meta.auction_company_name =
          $('td:contains("Auction"), th:contains("Auction")').next().first().text().trim() ||
          $('[class*="auction-company"]').first().text().trim() ||
          '';

        if (!meta.auction_company_name) {
          const text = $('body').text();
          const companyMatch = text.match(/\b(TAA[A-Z0-9]+|CAA[A-Z0-9]+|LAA[A-Z0-9]+|MIRIVE[A-Z0-9]+|USS[A-Z0-9]*)\b/);
          if (companyMatch) {
            meta.auction_company_name = companyMatch[1];
          }
        }
      } catch (e) {
        console.warn('Failed to extract auction metadata from DOM:', e);
      }

      return meta;
    }

    function normalizeLotNo(value) {
      const raw = String(value || '').trim();
      // Keep digits and separators, remove alphabets as requested.
      return raw.replace(/[A-Za-z]/g, '').replace(/\s+/g, '');
    }

    function normalizeAuctionDate(value, referenceYear = '') {
      const raw = String(value || '').trim();
      if (!raw) {
        return '';
      }

      // Normalize common full-width variants from TAACAA text (e.g. ２／２１（Sat）).
      const normalizedRaw = raw
        .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 65248))
        .replace(/／/g, '/')
        .replace(/－/g, '-')
        .replace(/（/g, '(')
        .replace(/）/g, ')')
        .replace(/\([^)]*\)/g, '')
        .trim();

      // yyyy/mm/dd or yyyy-mm-dd
      let match = normalizedRaw.match(/\b(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})\b/);
      if (match) {
        const y = match[1];
        const m = match[2].padStart(2, '0');
        const d = match[3].padStart(2, '0');
        return `${y}-${m}-${d}`;
      }

      // mm/dd (e.g. "2/17 (Tue)")
      match = normalizedRaw.match(/\b(\d{1,2})\/(\d{1,2})\b/);
      if (match) {
        const year = String(referenceYear || new Date().getFullYear());
        const m = match[1].padStart(2, '0');
        const d = match[2].padStart(2, '0');
        return `${year}-${m}-${d}`;
      }

      // Do not return non-date text like "Last update".
      return '';
    }

    function getPopupImageUrls() {
      const popupRoots = [
        '.lightbox:visible',
        '.modal:visible',
        '.popup:visible',
        '.image-viewer:visible',
        '.gallery-modal:visible',
        '[class*="lightbox"]:visible',
        '[class*="modal"]:visible',
        '[id*="viewer"]:visible',
      ];

      const urls = [];

      popupRoots.forEach(function (rootSelector) {
        const $root = $(rootSelector);
        if (!$root.length) {
          return;
        }

        // 1) Direct image sources (normal + lazy)
        $root.find('img').each(function () {
          const candidates = [
            $(this).attr('src'),
            $(this).attr('data-src'),
            $(this).attr('data-original'),
            $(this).attr('data-lazy'),
            $(this).attr('data-zoom-image'),
          ];

          candidates.forEach(function (candidate) {
            const normalized = normalizeUrl(candidate || '');
            if (isLikelyImageUrl(normalized)) {
              urls.push(normalized);
            }
          });
        });

        // 2) Anchor href links to image files
        $root.find('a[href]').each(function () {
          const href = normalizeUrl($(this).attr('href') || '');
          if (isLikelyImageUrl(href)) {
            urls.push(href);
          }
        });

        // 3) Background-image urls used by some sliders/viewers
        $root.find('*').each(function () {
          const bg = ($(this).css('background-image') || '').trim();
          if (!bg || bg === 'none') {
            return;
          }
          const match = bg.match(/url\((['"]?)(.*?)\1\)/i);
          if (match && match[2]) {
            const normalized = normalizeUrl(match[2]);
            if (isLikelyImageUrl(normalized)) {
              urls.push(normalized);
            }
          }
        });
      });

      // Merge with tc_web_ext style extraction for taacaa popup anchors.
      const merged = urls.concat(extractTcwebAnchorImageUrls());
      return Array.from(new Set(merged));
    }

    function extractTcwebAnchorImageUrls() {
      const baseUrl = 'https://taacaa.jp/app/common/carImageFile.do?path=';
      const imageUrls = [];

      // English popup links: popupImageWithKakakuColEng('id', index)
      $('a[href*="popupImageWithKakakuColEng"]').each(function () {
        const imgSrc = $(this).find('img').attr('src') || '';
        if (!imgSrc) {
          return;
        }
        let path = imgSrc.replace(/^\/app\/common\/carImageFile\.do\?path=/, '');
        if (!path.startsWith('/')) {
          path = '/' + path;
        }
        let full = normalizeUrl(baseUrl + path);
        if (full) {
          full = full.replace(/_(\d+)/, '_6');
          imageUrls.push(full);
        }
      });

      // JP popup links: popupImageWithKakakuCol('id', index)
      $('a[href*="popupImageWithKakakuCol"]').each(function () {
        const imgSrc = $(this).find('img').attr('src') || '';
        if (!imgSrc) {
          return;
        }
        let path = imgSrc.replace(/^\/app\/common\/carImageFile\.do\?path=/, '');
        if (!path.startsWith('/')) {
          path = '/' + path;
        }
        let full = normalizeUrl(baseUrl + path);
        if (full) {
          full = full.replace(/_(\d+)/, '_U');
          imageUrls.push(full);
        }
      });

      if (imageUrls.length > 0) {
        imageUrls[0] = imageUrls[0].replace(/_(\d+|U)/, '_7');
      }

      return imageUrls.filter((u) => isLikelyImageUrl(u));
    }

    function requestImageDownloads(urls, chassis) {
      if (!Array.isArray(urls) || urls.length === 0 || !chrome?.runtime?.sendMessage) {
        return;
      }

      chrome.runtime.sendMessage(
        {
          action: 'downloadImages',
          urls: urls,
          chassis: chassis || 'tcweb',
        },
        function (response) {
          if (chrome.runtime.lastError) {
            console.warn('Image download message error:', chrome.runtime.lastError.message);
            return;
          }
          if (response && response.failed > 0) {
            console.warn('Some images failed to download:', response);
          }
        }
      );
    }

    function isLikelyImageUrl(url) {
      if (!url || typeof url !== 'string') {
        return false;
      }
      if (url.startsWith('data:image/')) {
        return true;
      }
      return /\.(jpg|jpeg|png|gif|webp|bmp|svg)(\?.*)?$/i.test(url);
    }

    function normalizeUrl(url) {
      if (!url) {
        return '';
      }

      if (/^https?:\/\//i.test(url)) {
        return url;
      }

      if (url.startsWith('//')) {
        return window.location.protocol + url;
      }

      try {
        return new URL(url, window.location.origin).toString();
      } catch (e) {
        return url;
      }
    }
  }

  $(document).ready(initTaacaaBidExtension);
})();
