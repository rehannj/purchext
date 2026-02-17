(function () {
  function initTaacaaBidExtension() {
    const detail_page_jpn =
      "https://taacaa.jp/app/preinspection/carDetail.view";
    const detail_page_en =
      "https://taacaa.jp/app/en/preinspection/carDetail.view";
    const show_bid = "https://purchase.datawise.pk/api/extension-api-others";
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
       <div style="display:flex; flex-direction:row;">
        <div style="background-color:#FFEA00; padding:3px; font-family:Arial; width:100%; box-sizing:border-box;">
          <div style="display:flex; align-items:center; justify-content:space-between; width:100%;">
            <div style="flex:0 0 35%; display:flex; align-items:center; overflow:hidden;">
              <span title="${showName}" class="flag ${hrName}" style="margin-right:2px; margin-top:-2px;"></span>
              <div title="${country}" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:15px; color:black;">${country}</div>
            </div>
            <div style="flex:0 0 30%; text-align:center; font-weight:bold;">(${wholeBid})</div>
            <div style="flex:0 0 35%; text-align:right; font-size:15px; color:black;" title="${userId}">${user}</div>
          </div>
          <div style="display:flex; gap:3px; justify-content:center;">
            <input title="${showName}" style="width:95px; font-weight:bold; padding:5px; height:30px; text-align:center; border-radius:3px; border:none; background-color:white; color:${color};" disabled value="${bidPrice}" />
            <input title="${showName}" style="width:95px; font-weight:bold; padding:5px; height:30px; text-align:center; border-radius:3px; border:none; background-color:white;" disabled value="${remark}" />
          </div>
          </div>
        `;

      if (type === "" && showOther) {
        $bid_box += `
          <div style="justify-content:center; margin-top:5px;margin-left:5px;">
            <span class="show_other_data" 
                  style="
                    width: 10px;
                    height: 20px;
                    cursor:pointer;
                    background:#fff;
                    border:1px solid #ccc;
                    padding:3px 10px;
                    border-radius:4px;
                    font-weight:bold;
                    display:inline-block;
                  ">+</span>
          </div>
          
        `;
      }
      $bid_box += `</div>`;
      return $bid_box;
    };

    // === Floating Button ===
    if (currentUrl.includes("/BidList")) {
      const html = `<div id="modal_selection_div_id"
        style="right:15px;top:10px;width:130px;position:fixed;font-family:Gotham,Helvetica,Arial,sans-serif;
        border-radius:10px;padding:15px;background-color:#FFEA00;z-index:10000">
        <button id="load_bid_uss" style="padding:3px 12px;width:100%">Show Bid</button></div>`;
      $(html).insertAfter("#subnavi_shadow");
      setTimeout(() => $("#modal_selection_div_id").draggable(), 1000);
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

      $.ajax({
        type: "POST",
        url: show_bid,
        timeout: 15000,
        data: {
          action: "tcc_wp_overall_bid",
          language: site_lang,
          data: JSON.stringify(cars),
        },
        success: (res) => {
          const othersByKey = {};
          (res.other || []).forEach((other) => {
            const key = makeUniqueId(other.lot_no, date, other.chassis_code);
            if (!othersByKey[key]) othersByKey[key] = [];
            othersByKey[key].push(other);
          });

          if (!res?.data?.length) return;
          for (const record of res.data) {
            const color = getBidColor(
              parseInt($(".red").first().text().replace(/,/g, "")) || 0,
              record.rate
            );
            const show = `${record.user.user_id}(${record.country.hr_name})`;
             const others = othersByKey[id] || [];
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
            var id = makeUniqueId(record.lot_no, date, record.chassis_code);
            $(`#${id}`).append(html);

           

            if (others.length == 0) {
              var otherHtml = `
  <div style="
      padding: 10px;
    background: #f8d7da;
    color: #721c24;
    border: 1px solid #f5c6cb;
    border-radius: 5px;
    text-align: center;
    font-size: 14px;
    margin: 5px 41px;
    height: 24px;
  ">
      <p style="margin:0; font-weight:bold;">No other bids</p>
  </div>
`;
            } else {
              var otherHtml = others
                .map((o) => {
                  const otherShow = `${o.user.user_id}(${o.country.hr_name})`;
                  console.log(o.country.css_class);
                  return getUserData(
                    o.wholeBid,
                    otherShow,
                    o.country.css_class,
                    o.rate,
                    o.user.user_id,
                    o.country.country_code,
                    o.expense,
                    o.remark ?? "",
                    "black",
                    "other"
                  );
                })
                .join("");
            }
            var other_id = id + "_other";
            $(`#${id}`)
              .closest("tr")
              .next("tr")
              .find("td")
              .append(
                `<div class="bid-header" id="${other_id}" style="width:210px;float:right;margin-right:32px;display:none">${otherHtml}</div>`
              );
          }
        },
        error: (xhr) => console.error("AJAX Error:", xhr),
      });
    }

    $(document).on("click", ".show_other_data", function () {
      const mainDiv = $(this).closest("[id]"); // div with unique id inside TD
      var id = mainDiv.attr("id");
      console.log(id);
      id = id + "_other";

      $("#" + id).toggle('slow');

      // Switch + ↔ -
      const btn = $(this);
      btn.text(btn.text().trim() === "+" ? "-" : "+");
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
