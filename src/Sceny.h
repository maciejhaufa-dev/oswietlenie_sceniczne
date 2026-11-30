//###########################################################
//
//  OŚWIETLENIE SPEKTAKLU - Paulina - Matematya Miłości 27-28.06.2026
//
//###########################################################

#ifndef SCENY_H
#define SCENY_H

#include "Lampy.h"

// Deklaracje zmiennych globalnych z Main.cpp
extern volatile int8_t currentScene;
extern volatile int16_t sceneStep;
extern unsigned long lastSceneTime;


// Zmienne do obsługi efektu ogniska
unsigned long lastFireTime = 0;       // Pamięta czas ostatniego mignięcia
int currentFireInterval = 100;        // Przechowuje wylosowany czas do następnego mignięcia (w ms)

// Deklaracje funkcji
void stopAll(bool verbose);

struct KomendaSwietlna; 

// Definicja struktury Scena
struct Scena {
    const char* nazwa;
    const char* opis;
    const KomendaSwietlna* komendy; 
    uint8_t liczbaKomend;
    bool sekwencyjna;
};

//===========================================================
// Doświetlenie fronów aktorów za pomocą nowych barów
//===========================================================


void bar_prawy(bool stan)
{
    if(stan==true)
    {
        Lampa(27, 71, 255);     //R
        Lampa(27, 72, 255);     //G
        Lampa(27, 73, 100);     //B

        Lampa(27, 70, 200);
    }

    else if(stan==false)
    {
        Lampa(27, 70,0);
    }
}

void bar_lewy(bool stan)
{
    if(stan==true)
    {
        Lampa(18, 41, 255);     //R
        Lampa(18, 42, 255);     //G
        Lampa(18, 43, 100);     //B
        
        Lampa(18, 40, 200);
    }
    
    else if(stan==false)
    {
        Lampa(18, 40,0);
    }
}
void bar_tyl(bool stan)
{
    if(stan==true)
    {
        Lampa(27, 11, 255);     //R
        Lampa(27, 12, 255);     //G
        Lampa(27, 13, 100);     //B

        Lampa(27, 10, 200);
    }
    
    else if(stan==false)
    {
        Lampa(27, 10, 0);
    }
}
//=====================================================

// Główna funkcja logiki scen
void UruchomSceneLogika(uint8_t id) {
    if (id == 0) {
        //Dodanie presetów do koloru barów doświetlających
        //Lampa lewa
        Lampa(18, 41, 255);     //R
        Lampa(18, 42, 255);     //G
        Lampa(18, 43, 255);     //B
        
        Lampa(27, 11, 255);     //R
        Lampa(27, 12, 255);     //G
        Lampa(27, 13, 255);     //B

        Lampa(27, 71, 255);     //R
        Lampa(27, 72, 255);     //G
        Lampa(27, 73, 255);     //B
        
        
        stopAll(true);
        return;
    }

    switch (id) {
        
// ================================ SCENA 1.0 (UPADEK)==============================
        case 1:
            if (sceneStep == 0) {
                Lampa(10,1);
                Lampa(11,1);
                Lampa(21,1);
                bar_lewy(true);
                sceneStep++; lastSceneTime = millis();
            }
            break;

// ================================ SCENA 1.1 (CIEMNOŚĆ) ==================================
        case 2:
            if (sceneStep == 0) {     
                stopAll(true);
                sceneStep++; lastSceneTime = millis(); 
                }
            break;

// ================================ SCENA 2.0 (POTRZEBA PRZEMIANY) ===================================
        case 3:
            if (sceneStep == 0) { 
                Lampa(10,1);
                Lampa(11,1);
                Lampa(21,1);
                bar_lewy(true);
                sceneStep++; lastSceneTime = millis();
            }
            break;

// ================================ SCENA 2.1 (CIEMNOŚĆ) ==================================
        case 4:
             if (sceneStep == 0) {     
                stopAll(true);
                 sceneStep++; lastSceneTime = millis(); 
                }
            break;

// ================================ SCENA 3.0 (KAZANIE WURSTA) ==============================
        case 5:
            if (sceneStep == 0) { 
                Lampa(22, 1);
                bar_tyl(true);
            }
            break;

// ================================ SCENA 3.1 (SALON) ==================================
        case 6:
            if (sceneStep == 0) {     
                Lampa(10, 1); 
                Lampa(11, 1);  
                Lampa(21,1);
                bar_lewy(true);
                sceneStep++; 
                lastSceneTime = millis(); 
            }
            else if (sceneStep == 1) { //Zwłoka czasowa 2 sekundy
                 if (millis() - lastSceneTime >= 2000) {
                     sceneStep++;
                     lastSceneTime = millis();
                 }
             }
            else if(sceneStep >=2){
                    Lampa(22,0);
                    bar_tyl(false);
                sceneStep++; 
                lastSceneTime = millis(); 
                }
            break;

// ================================ SCENA 3.2 (ŚLUB)  ================================
        case 7:
            if (sceneStep == 0) { 
                Lampa(1,1);
                sceneStep++; 
                lastSceneTime = millis(); 
            }
            break;
// ================================ SCENA 3.3 (CIEMNOŚĆ) ==================================
        case 8:
                 if (sceneStep == 0) {     
                stopAll(true);
                 sceneStep++; lastSceneTime = millis(); 
                }
            break;

// ================================ SCENA 4.0 (GABINET) ==============================
        case 9:
            if (sceneStep == 0) {   
                Lampa(12,1);  
                Lampa(19,1);  
                Lampa(20,1);
                bar_prawy(true);
                sceneStep++; 
                lastSceneTime = millis();
            } 

            break;

// ================================ SCENA 4.1 (ULICA) ==================================
        case 10:
                 if (sceneStep == 0) {     
                    Lampa(1,1);
                    Lampa(2,1);

                 sceneStep++; lastSceneTime = millis(); 
                }

                else if (sceneStep == 1) { //Zwłoka czasowa 2 sekundy
                 if (millis() - lastSceneTime >= 2000) {
                     sceneStep++;
                     lastSceneTime = millis();
                 }
             }
            else if(sceneStep >=2){
                    Lampa(12,0);
                    Lampa(19,0);
                    Lampa(20,0);
                    bar_prawy(false);
                sceneStep++; 
                lastSceneTime = millis(); 
                }
            break;

        // ================================ SCENA 4.2 (CIEMNOŚĆ) ==================================
        case 11:
             if (sceneStep == 0) {     
                stopAll(true);
                 sceneStep++; lastSceneTime = millis(); 
                }
            break;
        // ================================ SCENA 5.0 (PRACA ŻYWEGO RÓŻAŃCA)============================
        case 12:
            if (sceneStep == 0) {   
                Lampa(12,1);  
                Lampa(19,1);  
                Lampa(20,1);
                bar_prawy(true);
                sceneStep++; 
                lastSceneTime = millis();
            } 
            break;

        // ================================ SCENA 5.1 (CIEMNOŚĆ) ==================================
        case 13:
             if (sceneStep == 0) {     
                stopAll(true);
                 sceneStep++; lastSceneTime = millis(); 
                }
            break;

        // ================================ SCENA 6.0 (PAPIEŻ) ===========================
        case 14:
            if (sceneStep == 0) {   
                Lampa(1,1);
                Lampa(21,1);

                sceneStep++;
                lastSceneTime = millis();
            } 
            
            break;

        // ================================ SCENA 6.1 (GRÓB) ==========================
        case 15:
           if (sceneStep == 0) {   
             Lampa(21,0);
             Lampa(22,1);
             bar_tyl(true);
            sceneStep++;
            lastSceneTime = millis();
            } 
            
            break;

        // ================================ SCENA 6.2 (WYJŚCIE PAPIEŻA) ==========================
        case 16:
           if (sceneStep == 0) {   
             Lampa(1, 0);
             
            sceneStep++;
            lastSceneTime = millis();
            } 
            
            break;

        // ================================ SCENA 6.3 (CIEMNOŚĆ) =================
        case 17:
            if (sceneStep == 0) 
            { 
                stopAll(true);
                sceneStep++; lastSceneTime = millis(); 
            }
            break;

        // ================================ SCENA 7.0 (OSZUSTWO) ================================
        case 18:
            if (sceneStep == 0) { 
                Lampa(12, 1); 
                Lampa(19, 1); 
                Lampa(20, 1); 
                bar_prawy(true);
 
                sceneStep++; lastSceneTime = millis(); 
            }
           
            break;

        // ================================ SCENA 7.1 (CIEMNOŚĆ) =================================
        case 19:
             if (sceneStep == 0) {     
                stopAll(true);
                 sceneStep++; lastSceneTime = millis(); 
                }
            break;

        // ================================ SCENA 8.0 (SALON) =================================
        case 20:
        
            if (sceneStep == 0) {
                Lampa(10, 1); // Lampa 2 ON
                Lampa(11,1);
                Lampa(21,1);
                bar_lewy(true);
                sceneStep++; 
                lastSceneTime = millis();
            } 
            break;

        // ================================ SCENA 8.1 (CIEMNOŚĆ) ==================================
        case 21:
             if (sceneStep == 0) {     
                stopAll(true);
                 sceneStep++; lastSceneTime = millis(); 
                }
            break;

        // ================================ SCENA 9.0 (FINAŁ) =============================
         case 22:
        
             if (sceneStep == 0) {
                Lampa(10, 1); 
                Lampa(11, 1); 
                Lampa(12, 1); 
                
                Lampa(1, 1);
                Lampa(2, 1);

                Lampa(19, 1);
                Lampa(20, 1);
                Lampa(21, 1);

                bar_prawy(true);
                bar_lewy(true);

                sceneStep++; lastSceneTime = millis(); 
            }
           
            break;


        } 
    }

        

// =========================================================================
// TABLICA DLA INTERFEJSU WWW
// =========================================================================
#ifdef DEFINIUJ_SCENY
static const Scena sceny[] = {
    {"WYGAŚ WSZYSTKO", "Wyłącza wszystkie światła", nullptr, 0, false},
    
    // Przesunięcie ID o 1 względem starej instrukcji "case x" w kodzie Arduino
    {"SCENA 1.0", "UPADEK", nullptr, 0, false},                  // ID 1 (stary case 0)
    {"SCENA 1.1", "CIEMNOŚĆ", nullptr, 0, false},                // ID 2 (stary case 1)
    {"SCENA 2.0", "POTRZEBA PRZEMIANY", nullptr, 0, false},      // ID 3 (stary case 2)
    {"SCENA 2.1", "CIEMNOŚĆ", nullptr, 0, false},                // ID 4 (stary case 3)
    {"SCENA 3.0", "KAZANIE WURSTA", nullptr, 0, false},          // ID 5 (stary case 4)
    {"SCENA 3.1", "SALON", nullptr, 0, false},                   // ID 6 (stary case 5)
    {"SCENA 3.2", "ŚLUB CZYSTOŚCI", nullptr, 0, false},          // ID 7 (stary case 6)
    {"SCENA 3.3", "CIEMNOŚĆ", nullptr, 0, false},                // ID 8 (stary case 7)
    {"SCENA 4.0", "GABINET", nullptr, 0, false},                 // ID 9 (stary case 8)
    {"SCENA 4.1", "ULICA", nullptr, 0, false},                   // ID 10 (stary case 9)
    {"SCENA 4.2", "CIEMNOŚĆ", nullptr, 0, false},                // ID 11 (stary case 10)
    {"SCENA 5.0", "PRACA ŻYWEGO RÓŻAŃCA", nullptr, 0, false},    // ID 12 (stary case 11)
    {"SCENA 5.1", "CIEMNOŚĆ", nullptr, 0, false},                // ID 13 (stary case 12)
    {"SCENA 6.0", "PAPIEŻ", nullptr, 0, false},                  // ID 14 (stary case 13)
    {"SCENA 6.1", "GRÓB", nullptr, 0, false},                    // ID 15 (stary case 14)
    {"SCENA 6.2", "WYJŚCIE PAPIEŻA", nullptr, 0, false},         // ID 16 (stary case 15)
    {"SCENA 6.3", "CIEMNOŚĆ", nullptr, 0, false},                // ID 17 (stary case 16)
    {"SCENA 7.0", "OSZUSTWO", nullptr, 0, false},                // ID 18 (stary case 17)
    {"SCENA 7.1", "CIEMNOŚĆ", nullptr, 0, false},                // ID 19 (stary case 18)
    {"SCENA 8.0", "SALON", nullptr, 0, false},                   // ID 20 (stary case 19)
    {"SCENA 8.1", "CIEMNOŚĆ", nullptr, 0, false},                // ID 21 (stary case 20)
    {"SCENA 9.0", "FINAŁ", nullptr, 0, false},                   // ID 22 (stary case 21)
   
};
static const uint8_t LICZBA_SCEN = sizeof(sceny) / sizeof(Scena);
#endif

#endif